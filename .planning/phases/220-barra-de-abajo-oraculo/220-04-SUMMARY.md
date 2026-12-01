---
phase: 220-barra-de-abajo-oraculo
plan: 04
subsystem: app (el-templo-app)
tags: [oraculo, tarjeta-de-planes, portada, novelty-dot, tests]
requires: ["220-01", "220-02", "220-03"]
provides:
  - OraculoPlanCard.vue (tarjeta de planes, variante B provisoria: solo dibuja el modelo y emite `open`)
  - NoveltyDot.vue + mixin pd-novelty-dot (aspecto único del punto de novedad)
  - GuiaHomePage.vue como portada de Oráculo (título, tarjeta de planes, "Empezá acá", "Tus músculos")
affects: ["220-05", "220-06", "220-07"]
tech-stack:
  added: []
  patterns: ["componente que solo dibuja un modelo puro (prop model + emit open)", "test de lectura del .vue como texto con plantilla/script/estilos separados"]
key-files:
  created:
    - el-templo-app/src/components/NoveltyDot.vue
    - el-templo-app/src/modules/plan/components/OraculoPlanCard.vue
    - el-templo-app/src/modules/plan/components/__tests__/oraculo-plan-card-source.test.ts
    - el-templo-app/src/modules/anatomy/pages/__tests__/oraculo-home-source.test.ts
  modified:
    - el-templo-app/src/css/_premium-card.scss
    - el-templo-app/src/modules/anatomy/pages/GuiaHomePage.vue
requirements-completed: [NAV-01]
metrics:
  tasks: 2
  files: 6
  completed: 2026-11-30
---

# Fase 220 Plan 04: tarjeta de planes y portada de Oráculo

Al entrar a la portada (todavía por el botón "Guía") el alumno ve "Oráculo" con su bajada, la tarjeta de planes
en vivo (se carga en cada entrada y tocarla abre Planes) y las dos tarjetas de siempre; el punto de novedad
aparece al lado del rótulo de la tarjeta que lo causó. `MainLayout.vue`, `PlanesPage.vue` y `plan-card.ts` no
se tocaron.

## Commits

- `cec54f5e5` feat(220-04): tarjeta de planes de Oráculo (variante B provisoria) y punto de novedad
- `6fb2c390b` feat(220-04): portada de Oráculo con título, tarjeta de planes y punto en las tarjetas

## Verificación

- Tests: `oraculo-plan-card-source` 11 verdes, `oraculo-home-source` 10 verdes (21 en total).
- Typecheck (`vue-tsc`, comando de pares): tras cada tarea la salida es IGUAL al bloque "Pares" de la línea de
  base (20 errores, 11 pares, ningún par nuevo; `diff` vacío).
- eslint sobre los seis archivos tocados: 0 errores. Prettier aplicado antes de cada `git add`.
- Chequeo de estilos (`220-scss-check.cjs`): `OK` para `NoveltyDot.vue`, `OraculoPlanCard.vue` y `GuiaHomePage.vue`.
- Greps de aceptación: `OraculoPlanCard.vue` no contiene `useRouter`, `Store` ni `axios` (ni siquiera en
  comentarios); 1 solo `<button`; `GuiaHomePage.vue` con 1 solo `<h1`, sin `markPlanSummarySeen` y con
  `min-height: 248px`; `_premium-card.scss` solo con líneas agregadas (el mixin, +11); el diff no incluye
  `MainLayout.vue`, `PlanesPage.vue` ni `plan-card.ts`; sin archivos borrados. El diff de `GuiaHomePage.vue` no
  toca textos de las dos tarjetas de hoy ni las reglas `__kicker`, `__ttl`, `__txt`, `__grow`, `__cta` y `__fig`.

## Mutaciones probadas (todas pusieron el test en rojo y se revirtieron desde una copia)

`oraculo-plan-card-source`:
- `markPlanSummarySeen` en el script de la tarjeta: rojo "no pide datos ni marca visto".
- Segundo `<button>` en la plantilla: rojo "UNA etiqueta button".
- Arco del reloj sin `v-if`: rojo "arco condicionado".
- `<NoveltyDot />` sin `v-if="model.dot"`: rojo.
- Rótulo "Tu plan" escrito a mano en la plantilla: rojo "ningún texto suelto".
- `transition` en los estilos: rojo.
- `min-height: 176px` cambiado: rojo.
- `NoveltyDot`: sin `aria-hidden` en el punto: rojo; texto "Novedad" escrito a mano: rojo.

`oraculo-home-source`:
- Tarjeta de planes debajo de "Empezá acá": rojo D-08.
- `v-if="showTusMusculos"` en el botón de "Empezá acá": rojo DP-6.
- "Ver la guía" cambiado: rojo D-07 (y D-19, porque "Guía" no puede estar escrito a mano).
- Sin `cargarPlan()` en `onMounted`: rojo cableado. Sin `ensureMemberState(`: rojo cableado. Sin `@open="abrirPlanes"`:
  rojo cableado. `abrirPlanes` navega a `guia`: rojo cableado y datos.
- `markPlanSummarySeen` en el script de la página: rojo D-13.
- `hasUnseenPlan` alimentado por `summary.hasUnseen`: rojo datos.
- `<NoveltyDot />` dentro de "Tus músculos": rojo D-12. `<NoveltyDot />` sin `v-if="notices.intro"`: rojo D-12.
- `min-height: 248px` cambiado a 0: rojo DP-11.
- Segundo `<h1>`: rojo D-19.

## Desvíos / decisiones

- Ninguno respecto del plan ni del contrato. Detalles de implementación:
  - El reloj reparte en `ring` / `iconName` (dos `computed` en el componente) para que TypeScript acote la unión
    `PlanCardDial` en la plantilla sin `any`. Con `kind: 'track'` se dibuja solo la pista; con `ring` y progreso 0
    no se dibuja el arco.
  - `NoveltyDot.vue` tiene dos `<span>` hermanos como raíz (punto y texto para lector de pantalla), como pedía el
    plan; los estilos `scoped` le funcionan igual.
  - El punto va pegado al texto del rótulo sin espacio en la plantilla (`Empezá acá<NoveltyDot ...>`), para que
    el margen izquierdo de 8 px sea el único hueco. Prettier lo deja en una forma poco linda (`>Empezá acá<NoveltyDot
    ... /></span>`) pero equivalente. En la tarjeta de planes, Prettier agregó un espacio de borde dentro del
    `<span>` del rótulo (`<span> {{ label }}<NoveltyDot /> </span>`): colapsa en el renderizado.
  - El test de la portada compara los textos de las tarjetas de hoy con la plantilla con espacios y saltos de línea
    colapsados, así el formato de Prettier no lo rompe.
  - `cargarPlan()` no tiene `try/catch`: `usePlanSummaryStore.load()` ya devuelve `ok | error | stale` y no lanza.

## Para el UAT (no hay navegador: el CSS está escrito siguiendo el UI-SPEC al pie)

En un teléfono de 360 px de ancho (y también a 320, 390 y 430, y con letra grande):
1. Que el texto de las dos tarjetas de hoy entre en 248 de alto. El 248 es un cálculo con anchos estimados: si algo
   se corta, subir el número de a 4 (`min-height` de `.guia-home__card`). Es la duda más importante.
2. Que el botón de cada tarjeta ("Ver la guía", "Explorar") quede pegado abajo (depende del cambio a `display: flex`
   en la tarjeta y de `flex: 1 1 auto` en `__in`, DP-31).
3. Que la página scrollee hasta ver "Tus músculos" entera y que no quede un hueco debajo ni una barra extra. Duda de
   layout: `.guia-home__hub` pasó a `flex: 1 0 auto` y las tarjetas conservan `flex: 1 1 0` con `min-height: 248px`.
   El plan asume que el alto del hub sale de la suma de los mínimos; si algún navegador (WebKit/Android WebView) calcula
   el alto automático del hub con base 0 y las tarjetas se superponen o se achican, habría que darle al hub una altura
   por contenido (por ejemplo, `flex-basis` fijo en las tarjetas). Mirar en iPhone real.
4. En la tarjeta de planes: texto en 2 líneas de título y 2 de situación (crece a ~194), reloj centrado verticalmente,
   leyenda del reloj en una sola línea, columna de texto y reloj sin pisarse a 320 de ancho, con los estados 3, 5, 7,
   11 y 12 de la tabla del UI-SPEC y con un nombre de plan de dos líneas.
5. Escritorio (riel lateral, página de 630 de ancho): la tarjeta de planes de 602 de ancho con el reloj a 16 del borde.
6. El punto al lado de "Tu plan" y de "Empezá acá": que quede alineado con la línea del rótulo (`vertical-align: 0`)
   y que, con los dos avisos, haya uno en cada tarjeta.
7. El estado cargando (barras quietas, mismo alto) y el de error (ícono, texto de ayuda) se pueden forzar
   cortando la red.

## Known Stubs

Ninguno. Los textos [BORRADOR] que dibuja la tarjeta (`newPlan`, `expired`, `errorHint`) vienen de `oraculo-copy.ts`.

## Threat Flags

Ninguno. T-220-12 (marcar "visto" por mirar) cubierto por tests de fuente en la tarjeta y en la página; T-220-14
(medición de layout) cubierto por el test sin `getBoundingClientRect`/`ResizeObserver`; T-220-15: todo se
interpola con `{{ }}`, sin `v-html` (el test de la tarjeta lo prohíbe). T-220-13 depende del `reset()` al
desloguear, que cablea el plan 06.

## Self-Check: PASSED

Archivos creados presentes; los dos commits están en `git log`; typecheck igual a la línea de base.
