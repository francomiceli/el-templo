---
phase: 220-barra-de-abajo-oraculo
plan: 07
subsystem: verificación final (sin cambios de código)
tags: [oraculo, verificacion, trazabilidad, uat]
requires: ["220-01", "220-02", "220-03", "220-04", "220-05", "220-06", "220-08"]
provides:
  - 220-UAT.md (34 pruebas para Franco, preguntas sobre su elección, textos y decisiones a confirmar)
  - trazabilidad de NAV-01 a NAV-04, D-01 a D-23 y el criterio 4 del ROADMAP
affects: []
key-files:
  created:
    - .planning/phases/220-barra-de-abajo-oraculo/220-UAT.md
    - .planning/phases/220-barra-de-abajo-oraculo/220-07-SUMMARY.md
  modified: []
requirements-completed: [NAV-01, NAV-02, NAV-03, NAV-04]
metrics:
  tasks: 2
  completed: 2026-11-30
---

# Fase 220 Plan 07: verificación final, trazabilidad y UAT

La fase 220 queda verificada con evidencia automática (typecheck, suite completa, lint, estilos, alcance, textos
viejos, aislamiento de íconos, D-13, calidad) y con una guía de prueba manual de 34 pruebas para Franco, que empieza
por lo más dudoso: cómo se ve la portada en un teléfono. No se tocó código de la app: ningún defecto encontrado.

Base de comparación: `146a03158` (HEAD de `220-TYPECHECK-BASELINE.md`). HEAD de la fase al verificar: `85770270d`
(42 commits desde la base, incluidos los de documentos).

## Commits

- `docs(220-07): UAT, verificación final y trazabilidad` (este SUMMARY y `220-UAT.md`, ver `git log`)

Ningún commit `fix(220-07)`: no hubo defectos.

## Resultado literal de cada control

1. **Typecheck** (comando de pares de `220-EJECUTORES.md`): antes se corrió `vue-tsc` sin filtros y terminó con salida 2
   (30 líneas, últimas con errores de la base: `router/index.ts TS2307`, `routes.ts TS7016`, `logger.ts TS2339`). La salida
   filtrada es **idéntica** al bloque "Pares" (`diff` vacío): 20 errores, 11 pares, ninguno nuevo.
2. **Suite completa** (`timeout 540 pnpm exec vitest run --exclude test/level-display.test.ts`, una sola vez, foreground,
   salida 0): **159 archivos verdes, 0 rojos; 2817 tests verdes, 0 rojos**. Duración 20 s. La línea de base antes de la fase
   (con `level-display`) era 142 archivos y 2560 tests: la fase sumó 17 archivos de test y 257 tests netos (descontados los que
   el plan 08 borró).
3. **Lint:** `git diff --name-only --diff-filter=AMR 146a03158 HEAD -- el-templo-app/src` da 43 archivos (42 `.ts`/`.vue` + 1
   `.scss`). `eslint` sobre los 42: salida 0, sin errores ni avisos. `prettier --check` sobre los 43: limpio.
   **Estilos** (`220-scss-check.cjs`, 11 `.vue`): `OK` en `NoveltyDot.vue`, `MainLayout.vue`, `AgoraPage.vue`, `GuiaHomePage.vue`,
   `TuCuerpoPage.vue`, `OraculoPlanCard.vue`, `TuPlanCard.vue`, `TuPlanCardSkeleton.vue`, `PlanesPage.vue`, `GuiaPage.vue` y
   `ProfilePage.vue`; salida 0.
4. **Alcance (DP-1, DP-10):** `git diff --stat` contra la base, vacío en `el-templo-api`, `el-templo-admin`, `el-templo-web`,
   `el-templo-app/package.json`, `pnpm-lock.yaml`, `version.txt`, `src-capacitor` y `quasar.config.js`. Archivos de
   migraciones en el diff: 0. `test/level-display.test.ts` y `utils/level-display.ts`: sin diff (no se arregló). Fuera de
   `el-templo-app/src` el diff solo toca `.planning/` (docs de la fase, ROADMAP, milestone y sketch 042).
5. **Entradas intactas (NAV-04, D-03):** diff vacío (0 líneas) en los once puntos de entrada: `boot/push-notifications.ts`,
   `utils/aviso-navigation.ts`, `config/destinations.ts`, `router/routes.ts`, `SponsorSheet.vue`, `today-card.ts`,
   `BlockChoiceCard.vue`, `BlockCard.vue`, `semana/BlockExercisesCard.vue`, `player/SummaryBlockCard.vue`,
   `semana/SemanaTab.vue` (todas existen en esas rutas). Paths: `training/guia` (L100), `training/guia/inicio` (L111),
   `training/guia/cuerpo` (L119), `training/guia/cuerpo/:slug` (L125), `planes`, `agora`; redirección `/empeza-aca` (L43).
   El único cambio en `training/routes.ts` saca `guia-inicio` del bloque condicional (DP-6): mismo path y mismo nombre.
6. **Textos viejos:** `Volver a la Guía`, `Ver en Planes`, `Ver la Guía`, `volverALaGuia` en `src` sin `__tests__`: vacío.
   En `MainLayout.vue`: `label: '`, `menu_book`, `card_membership`: vacío. `bold: 'Planes'` en `empeza-aca-content.ts`: vacío.
   `>Guía<` en `GuiaHomePage.vue`: vacío. Siguen: `Ver la guía` (GuiaHomePage L26), `label: 'Planes'` (notification-categories
   L28), `label: 'Guía'` (destinations L71). Un barrido de "pestaña/tab de Guía/Planes" en textos del alumno: solo 3
   comentarios de código, ningún texto visible.
   **Greps del addendum** `daysLeftLabel|classesLeft|expiredOn|CurrentState|ORACULO_SUBTITLE|ctaRenew|oraculo__title` sobre
   `src`: **un solo acierto, `oraculo-home-source.test.ts:69`**, que es la lista de cosas que el test afirma que NO están
   (`expect(...).not.toContain(gone)`); el nombre `ORACULO_SUBTITLE` ahí está armado por partes. No es un defecto.
   `git diff 03adcaa6c -- plan-timeline.ts` y su test: vacío.
7. **Elección aislada (DP-7):** `auto_stories` en un solo archivo fuera de tests (`utils/nav-tabs.ts`); `groups` como ícono de
   la barra solo en `nav-tabs.ts:57` (otros `groups` de `src` son íconos o variables ajenos a la fase: `EncuentroPage`,
   `ActivityInfoSheet`, `SessionSummary`, `MisInvitadosPage`). `grep "groups" modules/agora` sin tests: vacío. `oraculo-plan`
   solo en `OraculoPlanCard.vue`. En tests, `auto_stories` y `groups` aparecen solo como cadenas prohibidas
   (`main-layout-source.test.ts:97` y `agora-module.test.ts:85`, ambas `not.toContain`). `oraculo__title` ya no existe (ver 6).
8. **D-13 y T-220-01:** `markPlanSummarySeen` fuera de tests: solo `modules/plan/api.ts` (definición) y `PlanesPage.vue`
   (import L144 y llamada L287). `planSummaryStore.reset()` en `MainLayout.vue`: 1 línea (L343).
9. **Calidad** (24 archivos no-test de la lista): `console.log/warn/error`, `: any`, `as any`, `<any>`: vacío.
   `import.meta.env` en los 11 archivos nuevos no-test: vacío. `ranking`: vacío. `v-html`: vacío.
   `getBoundingClientRect`, `offsetHeight`, `ResizeObserver` en portada, tarjetas, layout, `NoveltyDot` y Ágora: vacío.
10. **Trazabilidad:** abajo (28 filas).
11. **Mutaciones:** abajo.
12. **Fallas:** ninguna; no hizo falta ningún `fix(220-07)`.

## Trazabilidad (28 filas)

Todas verificadas contra el código y los tests reales de la suite verde de arriba. "n/a" = sin test automático, con el motivo.

| Qué                                                                         | Plan       | Dónde                                                                                              | Test (archivo: caso)                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NAV-01 una sola sección con las tres tarjetas                               | 01, 04, 08 | `usePlanSummaryStore`, `plan-card.ts`, `OraculoPlanCard.vue`, `TuPlanCard.vue`, `GuiaHomePage.vue` | `plan-card.test` (21), `tu-plan-card-source.test` (15), `oraculo-plan-card-source.test` (21), `oraculo-home-source.test` (11: "D-08 … en ese orden", "D-07 las dos tarjetas de hoy conservan sus textos"), `plan-summary-store.test` (16)                                                                                                                                              |
| NAV-02 Oráculo en el lugar de Planes                                        | 02, 06     | `NAV_TABS` (quinto), `MainLayout.vue`                                                              | `nav-tabs.test`: "el orden es Mi Templo, Ágora, Entrenar, Reservas, Oráculo (D-02)"; `main-layout-source.test`: "los dos botones llevan :to=tab.to…"                                                                                                                                                                                                                                   |
| NAV-03 Ágora en el lugar de Guía                                            | 02, 05, 06 | `NAV_TABS` (segundo), módulo `agora`, layout                                                       | `nav-tabs.test` (orden y direcciones); `agora-module.test`: "el botón Ágora de la barra apunta a esa dirección y la marca"                                                                                                                                                                                                                                                             |
| NAV-04 enlaces y avisos siguen llegando                                     | 02, 05, 06 | direcciones sin renombrar, `INTRO_AUTO_OPEN_ROUTE`, entradas sin tocar                             | `guia-routes.test`: "ninguna de las direcciones de DP-2 cambió"; `intro-auto-open.test`: "INTRO_AUTO_OPEN_ROUTE son las historias, no la portada"; `push-destination.test` (9), `aviso-navigation.test` (3), `today-card.test` (201); `empeza-aca-content.test` (7); `profile-plan-row-source.test` (3); paso 5: diff vacío                                                            |
| D-01 nombres                                                                | 01, 02     | `oraculo-copy.ts`, `NAV_TABS`                                                                      | `oraculo-copy.test` (18, incluye "ningún texto usa vocabulario prohibido"); `nav-tabs.test`: "las etiquetas salen de oraculo-copy para las dos nuevas"                                                                                                                                                                                                                                 |
| D-02 lugares                                                                | 02, 06     | `NAV_TABS`                                                                                         | `nav-tabs.test`: "el orden es …" y "cada botón lleva a su dirección y las cinco son distintas"                                                                                                                                                                                                                                                                                         |
| D-03 directo al contenido                                                   | 02, 06     | `intro-auto-open.ts`, layout                                                                       | `intro-auto-open.test`: "INTRO_AUTO_OPEN_ROUTE son las historias (D-03)", "estando en la portada se abren igual las historias"; `main-layout-source.test`: "navega solo con INTRO_AUTO_OPEN_ROUTE"                                                                                                                                                                                     |
| D-04 espera al consentimiento                                               | 02, 06     | `decideIntroAutoOpen`, layout                                                                      | `intro-auto-open.test`: "gate unknown (D-04)", "gate pending (D-04)", "gate handled (D-04)" y el caso `open` con gate libre (los cuatro valores); `main-layout-source.test`: '"wait" sale ANTES de marcar el intento … (D-04)'                                                                                                                                                         |
| D-05 publicación conjunta                                                   | —          | sin bump ni push; Ágora provisoria                                                                 | n/a: es una regla de proceso. Evidencia: paso 4 (versión y `package.json` sin diff), `AgoraPage.vue` provisoria, nota del UAT                                                                                                                                                                                                                                                          |
| D-06 sketch y UI-SPEC                                                       | 07         | sketch 042 y UI-SPEC existen                                                                       | n/a: documentos. Existen `.planning/sketches/042-oraculo-y-barra/` y `220-UI-SPEC.md`                                                                                                                                                                                                                                                                                                  |
| **Criterio 4 del ROADMAP** "el diseño sale de un sketch elegido por Franco" | 08         | CONTEXT D-21 a D-23, sketch 042 variante D                                                         | **CUMPLIDO (elección de Franco, D-21 a D-23, 2026-11-30)**: "del sketch 42 iría con la B, tal vez podés usar la tarjeta premium que ya está ahí para eso, sumarle el botón de ver planes, y usar el color este terracota para la card en este caso (por eso la elección B); y que no tenga título de oráculo". Sin test: es una decisión; la implementa el plan 08 (filas D-21 y D-22) |
| D-07 portada de hoy más la tarjeta                                          | 04         | `GuiaHomePage.vue`                                                                                 | `oraculo-home-source.test`: "D-07: las dos tarjetas de hoy conservan sus textos", "DP-6: solo Tus músculos depende del interruptor"                                                                                                                                                                                                                                                    |
| D-08 planes primero                                                         | 04         | `GuiaHomePage.vue`                                                                                 | `oraculo-home-source.test`: "D-08: tarjeta de planes, Empezá acá, Tus músculos, en ese orden"                                                                                                                                                                                                                                                                                          |
| D-09 situación en vivo                                                      | 03, 08     | `plan-card.ts` + `buildPlanTimeline`                                                               | `plan-card.test`: "con plan vigente, el modelo es el de Tu plan, tal cual", "con un plan por vencer, tampoco hay una segunda regla", '"hoy" entra al modelo'; `plan-timeline.test` (34)                                                                                                                                                                                                |
| D-10 toca y va a Planes con vuelta                                          | 04, 05, 08 | `abrirPlanes`, enlace `planes-back`                                                                | `oraculo-plan-card-source.test`: "la raíz es la que emite open al tocar cualquier parte (D-10)"; `oraculo-home-source.test`: "cableado: la tarjeta carga, se dibuja y navega"; `planes-page-source.test`: "lleva a la ruta de la portada por nombre, nunca con router.back()"                                                                                                          |
| D-11 un solo punto                                                          | 02, 06     | `navTabDot`                                                                                        | `nav-tabs.test`: "oráculo con los dos avisos → un solo punto con el texto de los dos (D-11)"; `main-layout-source.test`: "hay exactamente dos puntos (barra y riel)…"                                                                                                                                                                                                                  |
| D-12 punto en la tarjeta                                                    | 03, 04, 08 | `model.hasNotice`, `NoveltyDot`, hueco `kicker-extra`                                              | `plan-card.test`: "hasNotice es hasUnseenPlan"; `oraculo-plan-card-source.test`: "el punto va en el hueco kicker-extra … solo con model.hasNotice", "el error lleva el mismo punto"; `oraculo-home-source.test`: "D-12: el punto va dentro del rótulo de Empezá acá… nunca en Tus músculos"                                                                                            |
| D-13 se apaga al entrar a la tarjeta                                        | 01, 04, 06 | solo `PlanesPage` marca visto                                                                      | `plan-summary-store.test`: "D-13: ningún load() marca visto"; `planes-page-source.test`: "D-13: Planes es quien marca visto…"; `oraculo-home-source.test`: "D-13: la portada nunca marca el plan como visto"; `main-layout-source.test`: "el layout no marca visto (D-13)"; `nav-tabs.test`: "dentro de /planes … sin punto (D-13)"; grep del paso 8                                   |
| D-14 Empezá acá solo alumnos nuevos                                         | 02         | `isIntroPending`                                                                                   | `new-member.test`: "alta hace 59 días → pendiente; hace 60 días → ya no (D-14)"; `nav-tabs.test`: "intro: alumno con 61 días de alta → false (D-14)"                                                                                                                                                                                                                                   |
| D-15 el vencimiento no prende el punto                                      | 02, 03     | entradas del punto                                                                                 | `nav-tabs.test`: "D-15: el vencimiento del plan no entra al punto" (lectura del archivo); `plan-card.test`: "un plan por vencer o vencido no prende el punto por sí solo (D-15)"                                                                                                                                                                                                       |
| D-16 Ágora visible, provisoria, sin punto                                   | 02, 05, 06 | módulo `agora`                                                                                     | `nav-tabs.test`: "agora, entrenar, reservas: nunca lleva punto (D-16)"; `agora-module.test`: "no hay nada tocable ni punto de novedad", "sin lógica ni datos"                                                                                                                                                                                                                          |
| D-17 sketch 042                                                             | —          | `.planning/sketches/042-oraculo-y-barra/`                                                          | n/a: documento (carpeta con README, index.html y assets)                                                                                                                                                                                                                                                                                                                               |
| D-18 íconos del sketch                                                      | 02         | dos nombres en `NAV_TABS`                                                                          | `nav-tabs.test`: "cada botón tiene ícono y los cinco son distintos"; greps del paso 7. Cerrada por D-23                                                                                                                                                                                                                                                                                |
| D-19 título según el sketch                                                 | 04         | —                                                                                                  | Reemplazada por D-22 (ya no hay bloque de título): ver D-22                                                                                                                                                                                                                                                                                                                            |
| D-20 situaciones de la tarjeta                                              | 03, 08     | `buildPlanTimeline`, `plan-card.ts`                                                                | `plan-timeline.test` (34 casos: vigente, por vencer, pausa, pase con saldo, sin plan, bienvenida, hueco con próxima) y `plan-card.test` (21: cargando, error, lista). Ya no hay "13 filas"                                                                                                                                                                                             |
| D-21 tarjeta = Tu plan en terracota con "Ver planes"                        | 08         | `TuPlanCard.vue` (`tone`, `showCta`, huecos), `OraculoPlanCard.vue`, `_premium-card.scss`          | `tu-plan-card-source.test` (15); `oraculo-plan-card-source.test`: "con el plan listo usa TuPlanCard en terracota y sin el botón de WhatsApp", "hay un botón por rama", "el texto del botón sale de PLAN_CARD_COPY.ctaView"                                                                                                                                                             |
| D-22 sin título                                                             | 08         | `GuiaHomePage.vue`                                                                                 | `oraculo-home-source.test`: "D-22: la pantalla no muestra título: un solo h1, solo para lector de pantalla", "D-22: la clase guia-home\_\_sr oculta el h1 sin sacarlo del árbol de accesibilidad"                                                                                                                                                                                      |
| D-23 íconos libro abierto y grupo de personas                               | 02         | `nav-tabs.ts`                                                                                      | Sin test del nombre a propósito (DP-7: ningún test fija los íconos). Evidencia: grep del paso 7. Se confirma en el UAT, pregunta (c)                                                                                                                                                                                                                                                   |

Filas sin test automático: D-05 (regla de proceso), D-06 y D-17 (documentos), criterio 4 (decisión de Franco) y D-23 (por
diseño, los íconos no se fijan en ningún test; solo el grep del paso 7 y la prueba manual 9). Ninguna fila quedó sin cobertura
real: no hay hallazgo bloqueante de trazabilidad. Los criterios 1, 2 y 3 del ROADMAP quedan cubiertos por NAV-01 a NAV-04.

## Mutaciones probadas en toda la fase (cada una puso el test en rojo y se revirtió)

- **Plan 01:** `ctaView` con "ranking"; `ctaRenew` igual a `ctaView`; store sin comparar `generation` (3 rojos), sin `if (inFlight)` (2), `finally` que baja `loading` sin mirar `generation`, la falla vacía `summary`, `reset()` sin limpiar `inFlight`; `branchToday` ignorando `branchTimezone` y devolviendo la zona por defecto sin perfil; `PlanesPage` con `fetchPlanSummary(` directo, sin `markPlanSummarySeen`, con `todayInTz(` y con `log.warn`.
- **Plan 02:** `isIntroPending` sin `isNewMember` (4 rojos); gate `handled` devolviendo `wait`; `INTRO_AUTO_OPEN_ROUTE` = `guia-inicio` (3); `agora` y `oraculo` intercambiados (3); `PLANES_PATH` fuera de Oráculo (3); sin `except` de Entrenar (4); etiqueta `plan` con los dos avisos (D-11); sin la condición de `/planes` en el punto (4, D-13); `guia-inicio` de vuelta dentro del bloque condicional.
- **Plan 03:** `daysLeftLabel` con días negativos; `classesLeft` sin `hasClassBalance`; orden pausa/próxima invertido; "Renovar" con próxima cargada; falla como bienvenida; punto desde `summary.hasUnseen` (7); tono `sin-plan` en la bienvenida; días sobre el saldo; `EXPIRING_SOON_DAYS` importado en `plan-card.ts`; saldo sobre "Vence hoy". (Los modelos del reloj y de los 13 estados se borraron en el plan 08.)
- **Plan 04:** tarjeta con `markPlanSummarySeen`, segundo `<button>`, `<NoveltyDot />` sin `v-if`, "Tu plan" a mano, `transition`, `min-height` cambiado; portada con la tarjeta de planes debajo de "Empezá acá" (D-08), `v-if` del interruptor en "Empezá acá", "Ver la guía" cambiado, sin `cargarPlan()` / `ensureMemberState(` / `@open="abrirPlanes"`, `abrirPlanes` a `guia`, `markPlanSummarySeen` en la página, punto alimentado por `summary.hasUnseen`, punto dentro de "Tus músculos" o sin `v-if`, `min-height: 248px` a 0, segundo `<h1>`; `NoveltyDot` sin `aria-hidden` y con texto a mano.
- **Plan 05:** `path: 'agora-x'`, `<button>` en Ágora, ícono `'groups'` a mano, sin `registerAgora(router)`, "Muy pronto" a mano; enlace "Oráculo" dentro de un `v-if` o después de "Tu plan", con `v-if="today"`, a mano, con `{ name: 'guia' }`; `aria-label="Volver a la Guía"`; `router.push({ name: 'guia' })` en la flecha; `routeName: 'guia'` en el cierre de las historias; rótulo `Planes` y "Ver la Guía" de vuelta; "Ver en Planes" de vuelta en Perfil; fila de Perfil a `guia-inicio`.
- **Plan 06:** `router.push({ name: 'guia' })` en la apertura (3 rojos); sin `planSummaryStore.reset()`; sin `aria-current` en el riel; `introStoriesChecked = true` antes del `wait` (D-04); navegar siempre; clave por `tab.to`; `.tab-dot` con valores a mano; sin `introStoriesSeenAt` en `oraculoNotices`; `alreadyChecked: false` fijo.
- **Plan 08:** `tone` por defecto `'terracota'` (tarjeta y esqueleto); sin `v-if="showCta"`; sin un `kicker-extra`; `tp-actions` sin `v-if`; `tone="terracota"` en `PlanesPage`; `$pd-cream-2` en el nombre del plan; espacio entre el rótulo y `kicker-extra`; `hasNotice` desde `summary.hasUnseen` (5); `error` con resumen previo; `loading` con `loadFailed` (3); sin "hoy" y con falla; sin `:show-cta="false"`, sin `.stop`, raíz sin `@click`, punto sin `v-if`, texto de error a mano, `transition`; `<h1>` sin la clase de solo lector, título y bajada de vuelta, `display: none` en `.guia-home__sr`; `ctaRenew` y `ORACULO_SUBTITLE` sin uso; `ctaView` con "ranking".
- **Plan 07:** sin mutaciones (no hay código nuevo).

## Desvíos y hallazgos

- **Desvío del plan:** el plan pedía `Te cargamos un plan nuevo` y "pendiente de Franco" en el UAT; el addendum (elección de Franco) lo deja sin efecto. El UAT no los usa. El `verify` automático del plan que buscaba "Te cargamos un plan nuevo" y "pendiente de Franco" quedó sin efecto por el mismo addendum.
- **Hallazgo menor (no se arregló, anotado en el UAT):** en el estado "cargando", `OraculoPlanCard.vue` no dibuja el punto de novedad junto a "Tu plan" (el esqueleto no lo lleva), aunque el modelo trae `hasNotice`. DP-17 decía "en todos los estados". Dura un instante, el botón de la barra sí lo muestra y aparece al llegar el dato. Decisión de Franco en el UAT (DP-17).
- **Hallazgo del código de antes (no tocado):** un plan regular con la fecha de fin ya pasada y sin pausa muestra "Vence pronto" (la regla cuenta `daysLeft <= 3` incluyendo negativos). Igual en Planes y en Oráculo.
- **Test rojo previo:** `test/level-display.test.ts` (2 casos, hay 6 niveles y el test espera 5). No se tocó ni se corrió en la suite final, como se pidió.
- **Aviso de CI:** la CI no typechequea la app; el único control de tipos es el de esta máquina (anotado en el UAT).
- El UAT sale con **34 pruebas** (el plan decía 22): el addendum pidió una prueba por situación de la tarjeta de planes (10 situaciones más cargando/error) y ya no hay título ni reloj.

## Known Stubs

- `AgoraPage.vue` es provisoria a propósito (D-16): la reemplaza la fase 221 y no se publica así (D-05). Sin otros stubs.

## Threat Flags

Ninguno: sin endpoints, rutas de auth, archivos ni esquemas nuevos fuera de los ya cubiertos por el modelo de amenazas de los planes
01 a 08. T-220-SC y T-220-22 (pasos 4 y 5: diff vacío), T-220-23 (paso 5 y tests de push y bandeja en la suite), T-220-01 (paso 8
y prueba 32 del UAT) y T-220-24 (paso 1: se comprobó que `vue-tsc` terminó antes de comparar) quedan cubiertos.

## Self-Check: PASSED

`220-UAT.md` (306 líneas, 34 pruebas, 8 secciones) y este SUMMARY existen; los controles 1 a 9 están corridos con resultado literal;
la tabla tiene las 28 filas; el criterio 4 figura como cumplido por la elección de Franco; el worktree queda limpio tras el commit.
