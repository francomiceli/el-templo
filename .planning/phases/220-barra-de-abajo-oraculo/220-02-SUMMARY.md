---
phase: 220-barra-de-abajo-oraculo
plan: 02
subsystem: app (el-templo-app)
tags: [oraculo, barra, nav-tabs, apertura-automatica, rutas, tests]
requires: ["220-01"]
provides:
  - isIntroPending (una sola regla de alumno nuevo con Empezá acá pendiente)
  - decideIntroAutoOpen / INTRO_AUTO_OPEN_ROUTE (apertura automática como función pura)
  - nav-tabs.ts (lista de botones, botón activo, punto unificado de Oráculo)
  - ruta guia-inicio registrada siempre
affects: ["220-04", "220-05", "220-06"]
tech-stack:
  added: []
  patterns: ["funciones puras con entrada plana y test de tabla de verdad", "lectura del .ts como texto para D-15"]
key-files:
  created:
    - el-templo-app/src/modules/guia/intro-auto-open.ts
    - el-templo-app/src/modules/guia/__tests__/intro-auto-open.test.ts
    - el-templo-app/src/utils/nav-tabs.ts
    - el-templo-app/src/utils/__tests__/nav-tabs.test.ts
    - el-templo-app/src/modules/training/__tests__/guia-routes.test.ts
    - el-templo-app/src/modules/training/__tests__/guia-routes-flag-off.test.ts
  modified:
    - el-templo-app/src/modules/guia/new-member.ts
    - el-templo-app/src/modules/guia/__tests__/new-member.test.ts
    - el-templo-app/src/modules/training/routes.ts
    - el-templo-app/src/config/featureFlags.ts
requirements-completed: [NAV-02, NAV-03, NAV-04]
metrics:
  tasks: 3
  files: 10
  completed: 2026-11-30
---

# Fase 220 Plan 02: lógica de la barra y portada siempre registrada

La barra (orden, botón activo, punto unificado de Oráculo) y la apertura automática de las historias de
"Empezá acá" existen como funciones puras con test, y la portada de Oráculo (`guia-inicio`) se registra aunque el
interruptor de anatomía esté apagado. `MainLayout.vue` no se tocó: el plan 06 cablea todo.

## Commits

- `68903e6fd` test(220-02): apertura automática de Empezá acá
- `d13008a06` feat(220-02): decisión pura de la apertura automática de Empezá acá
- `f2aab8d99` test(220-02): barra de abajo
- `5eb8f5f54` feat(220-02): lista de botones, botón activo y punto unificado de Oráculo
- `a5c569913` test(220-02): rutas de Oráculo con el interruptor de anatomía apagado
- `fac958398` feat(220-02): la portada de Oráculo se registra siempre

## Verificación

- Typecheck (`vue-tsc`, comando de pares): tras cada tarea la salida es IGUAL al bloque "Pares" de la línea de
  base (20 errores, 11 pares, ningún par nuevo). `featureFlags.ts TS2339` sigue con cantidad 1.
- Tests nuevos verdes: `new-member` 11 (7 nuevos de `isIntroPending`), `intro-auto-open` 18, `nav-tabs` 72,
  `guia-routes` 6, `guia-routes-flag-off` 3. Los 5 archivos juntos: 110 verdes.
- eslint sobre todos los archivos tocados: 0 errores. Prettier aplicado antes de cada `git add`.
- Greps de aceptación: `intro-auto-open.ts` tiene 1 `isIntroPending(` y 0 `isNewMember(`; `auto_stories` aparece
  en un solo archivo de `src` fuera de tests (`utils/nav-tabs.ts`); el test de la barra no menciona `auto_stories`
  ni `'groups'`; `nav-tabs.ts` no importa `featureFlags`, Vue, Pinia, router ni stores; `featureFlags.ts` cambió
  solo en comentario y sigue en `true`; `grep -c "path: 'training/guia" routes.ts` da 4; `MainLayout.vue` sin cambios.
- RED confirmado antes de cada implementación (los módulos no existían; el test del interruptor apagado fallaba
  solo en `guia-inicio`).

## Mutaciones probadas (todas pusieron el test en rojo y se revirtieron)

- `isIntroPending` sin `isNewMember`: 4 rojos (veterano a 60 días y sin `memberSince`, en `new-member` y en `intro-auto-open`).
- `'handled'` devolviendo `'wait'`: rojo el caso "gate handled" de la apertura automática.
- `INTRO_AUTO_OPEN_ROUTE` = `guia-inicio`: 3 rojos (ruta de las historias, abrir desde la portada, D-03).
- Intercambiar `agora` y `oraculo` en la lista: 3 rojos (orden, etiquetas, direcciones).
- Sacar `PLANES_PATH` del `match` de Oráculo: 3 rojos (`/planes`, `/planes/x`, `buildNavTabs` en `/planes`).
- Sacar el `except` de Entrenar: rojos en las cuatro direcciones de la guía (Oráculo no queda único activo, Entrenar sí se marca).
- Etiqueta `plan` con los dos avisos: rojo D-11.
- Sacar la condición de `/planes` del punto: 4 rojos (D-13).
- `guia-inicio` de vuelta dentro del bloque condicional: rojo el caso del interruptor apagado (único).

## Desvíos / decisiones

- Ninguno respecto del plan ni del contrato. Cada tarea se commiteó como par `test` + `feat` (los tests se
  escribieron y vieron fallar antes de la implementación; el commit de tests queda en rojo por diseño).
- Tests añadidos más allá de la lista del plan: `/planes/x` y `/planesXYZ` en el punto, `navTabIcon` con key
  desconocida (lanza con la key en el mensaje), `meta.requiresAuth` de las cuatro rutas de la guía, y que
  `nav-tabs.ts` no depende de Vue, Pinia, router, stores ni `featureFlags` (DP-6).
- `intro-auto-open.test.ts` suma el caso "estando en `guia-inicio` se abre igual" (la comparación es contra el
  nombre de las historias, no de la portada).
- El test D-15 lee `nav-tabs.ts` como texto sin comentarios (los de cabecera citan las reglas, no mencionan palabras vedadas).

## Para los planes siguientes

- Plan 04: con el interruptor apagado la ruta `guia-inicio` ahora existe, así que `GuiaHomePage.vue` sí se
  monta sin `tu-cuerpo`: el `v-if` de la tarjeta "Tus músculos" es obligatorio (si no, enlazaría a una ruta inexistente).
- Plan 06: `buildNavTabs({ notices: oraculoNotices({ ...profile, hasUnseenPlanUpdate, now }), path, evaluationEligible })`;
  `decideIntroAutoOpen` devuelve `wait` (no marcar), `skip` y `open` (marcar; `open` navega a `INTRO_AUTO_OPEN_ROUTE`).
  La lista trae `size` solo en Entrenar; los demás usan el 24px por defecto del layout.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-220-04 (apertura frente al pop-up), T-220-05 (punto eterno) y T-220-06 (botón marcado en pantalla
ajena) están cubiertos por tests con mutación.

## Self-Check: PASSED

Archivos creados presentes; los 6 commits están en `git log`; typecheck igual a la línea de base.
