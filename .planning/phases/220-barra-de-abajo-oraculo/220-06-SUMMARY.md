---
phase: 220-barra-de-abajo-oraculo
plan: 06
subsystem: app (el-templo-app)
tags: [oraculo, barra, riel, main-layout, apertura-automatica, tests]
requires: ["220-01", "220-02", "220-04", "220-05"]
provides:
  - MainLayout.vue cableado a nav-tabs.ts (barra y riel con la misma lista de cinco botones)
  - apertura automática de "Empezá acá" por decideIntroAutoOpen / INTRO_AUTO_OPEN_ROUTE
  - planSummaryStore.reset() al desloguear
  - main-layout-source.test.ts (primer test del layout)
affects: ["220-07"]
tech-stack:
  added: []
  patterns: ["layout sin lógica propia: todo sale de funciones puras con test", "test de lectura del .vue con plantilla, script y estilos separados y sin comentarios"]
key-files:
  created:
    - el-templo-app/src/layouts/__tests__/main-layout-source.test.ts
  modified:
    - el-templo-app/src/layouts/MainLayout.vue
requirements-completed: [NAV-02, NAV-03, NAV-04]
metrics:
  tasks: 2
  files: 2
  completed: 2026-11-30
---

# Fase 220 Plan 06: barra de abajo y riel con Ágora y Oráculo

La barra de abajo y el riel de escritorio muestran Mi Templo, Ágora, Entrenar, Reservas y Oráculo desde una sola
lista (`buildNavTabs`), con un único punto en Oráculo, `aria-current="page"` en el botón marcado y la apertura
automática de "Empezá acá" decidida por la función pura. El layout ya no tiene etiquetas, íconos, reglas de punto
ni de botón activo propias.

## Commits

- `ab9cfc282` feat(220-06): barra de abajo con Ágora y Oráculo, punto unificado y primer test del layout
  (los dos archivos del plan en un solo commit, como pide el plan).

`git diff --stat` de `MainLayout.vue`: 45 líneas agregadas, 96 quitadas (141 en total). El test nuevo suma 232.

## Qué cambió en `MainLayout.vue`

- Imports: se sumaron `decideIntroAutoOpen`, `INTRO_AUTO_OPEN_ROUTE`, `buildNavTabs`, `oraculoNotices` y
  `usePlanSummaryStore`; se quitó `ANATOMIA_ALUMNOS_ENABLED`. `isNewMember` queda (tip del QR, una sola vez).
- Logout: `planSummaryStore.reset()` justo después de `encuentrosStore.reset()` (T-220-01).
- Apertura automática: el `watch` conserva `let introStoriesChecked`, su comentario y `{ immediate: true }`; el
  cuerpo es `decision = decideIntroAutoOpen({ profile, gate, alreadyChecked: introStoriesChecked, routeName, now })`,
  después `if (decision === 'wait') return`, `introStoriesChecked = true` y `if (decision === 'open') void router.push(INTRO_AUTO_OPEN_ROUTE)`.
- Borrados con sus comentarios: `showIntroBadge`, `showPlanBadge`, `MobileTab`, `mobileTabs`, `TabDot`, `dotFor`,
  la `navTabs` vieja e `isTabActive`. En su lugar, `oraculoNoticesNow` (mismas entradas que `GuiaHomePage.vue`) y
  `navTabs = buildNavTabs({ notices, path: route.path, evaluationEligible })`.
- Plantilla: en los dos `v-for` la clave pasa a `tab.key` (`'rail-' + tab.key` en el riel), la clase activa a
  `tab.active` y se suma `:aria-current="tab.active ? 'page' : undefined"`. Clases y estructura sin cambios.
- Estilos: `.tab-dot` pasa a `@include pd-novelty-dot;` (mismos valores que tenía escritos a mano: `#f0e6d6` y
  `#7e4529` son `$pd-cream` y `$pd-btn-b`). `.mobile-tab__badge` y `.desktop-rail__badge` sin tocar.

## Verificación

- Typecheck (`vue-tsc`, comando de pares): tras la Tarea 1 y tras la Tarea 2 la salida es IGUAL al bloque "Pares" de
  la línea de base (`diff` vacío; 20 errores en 11 pares; ningún par nuevo).
- Tests: `main-layout-source` 22 verdes. Junto con `nav-tabs` (72), `intro-auto-open` (18), `new-member` (11),
  `avisos-store` (21), `community-consent-view` (15) y `community-consent-dialog-source` (10): 7 archivos, 169 verdes.
- eslint sobre `MainLayout.vue` y el test: 0 errores y 0 avisos (sin variables sin usar). Prettier `--check` limpio.
- Chequeo de estilos (`220-scss-check.cjs`): `OK src/layouts/MainLayout.vue`, salida 0.
- Greps de aceptación: ni `isTabActive`, `dotFor`, `showIntroBadge`, `showPlanBadge`, `ANATOMIA_ALUMNOS_ENABLED`,
  `menu_book` ni `card_membership` en el archivo (comentarios incluidos); `grep -n "label: '"` vacío; 2
  `v-for="tab in navTabs"`; 2 `aria-current="tab.active`; `isNewMember` solo en el import y en el tip del QR.
- El commit no borra archivos.

## Mutaciones probadas (todas ponen el test en rojo; cada una se revirtió restaurando una copia guardada antes de mutar)

1. `router.push({ name: 'guia' })` en lugar de `INTRO_AUTO_OPEN_ROUTE` (D-03): 3 rojos (destino, orden y rama).
2. Sacar `planSummaryStore.reset()`: 1 rojo (logout).
3. Sacar el `aria-current` del riel: 1 rojo.
4. Mover `introStoriesChecked = true` arriba de `if (decision === 'wait') return` (D-04): 1 rojo (el orden). Sin
   este caso la apertura se consumiría con el pop-up pendiente y el resto seguiría verde.
5. Sacar el `if (decision === 'open')` y navegar siempre: 1 rojo (rama `open`).
6. Clave de la barra de nuevo por `tab.to`: 1 rojo.
7. `.tab-dot` con los cuatro valores escritos a mano otra vez: 1 rojo.
8. Sacar `introStoriesSeenAt` de las entradas de `oraculoNotices`: 1 rojo (mismas entradas que la portada).
9. `alreadyChecked: false` fijo: 1 rojo.

## Desvíos / decisiones

- Ninguno respecto del plan, del contrato ni del UI-SPEC. Se sumaron al test, más allá de la lista del plan: que
  barra y riel no se crucen las clases, que no quede ninguna condición del perfil ni del gate escrita en la
  apertura (`gate === 'handled'`, `profile.onboardingCompleted`…), que `introStoriesChecked = true` aparezca una
  sola vez, que `isNewMember(` quede una sola vez (tip del QR), y la entrada `path: route.path` /
  `evaluationEligible` de `buildNavTabs`.
- Los comentarios nuevos del layout no nombran los identificadores borrados ni los íconos viejos (los greps leen
  el archivo entero).

## Sorpresas / cambios de comportamiento a saber

- Cambia el punto de "Empezá acá": antes lo veía cualquier alumno que nunca abrió las historias, de cualquier
  antigüedad; ahora solo los de menos de 60 días (D-14, buscado). Un alumno veterano que antes veía un punto fijo en
  Guía deja de verlo.
- Cambia el tamaño del ícono del botón de la guía: era 26 y Oráculo usa 24 (UI-SPEC "[ajuste]"; solo Entrenar
  conserva 26).
- El botón marcado de `/mi-templo`, `/reservas`, `/training` ahora se calcula por segmento (`pathIsUnder`): una ruta
  como `/mi-temploX` ya no marcaría Mi Templo (hoy no existe ninguna).
- La página de un encuentro (`/encuentros/:id`) sigue sin marcar ningún botón, como pide el UI-SPEC.

## Para el UAT (no hay navegador: lo que sigue se mira en teléfono)

1. **Cinco botones a 320 px de ancho:** que "Mi Templo", "Ágora", "Entrenar", "Reservas" y "Oráculo" entren sin
   cortarse ni pisarse (cada botón al menos 62 px de ancho y 56 de alto) y con la etiqueta en una línea. Mismo
   control a 360, 390 y 430, y con letra grande del sistema.
2. **Oráculo marcado estando en Planes:** entrar a Planes (desde la tarjeta de la portada) y comprobar que el botón
   marcado es Oráculo y que Entrenar no lo está; lo mismo dentro de las historias y de una ficha de "Tus músculos".
   Tocar Oráculo desde ahí lleva a la portada. Con lector de pantalla, el botón marcado se anuncia como página actual.
3. **El punto, con un alumno nuevo (menos de 60 días, sin abrir las historias):** punto en Oráculo y en la tarjeta
   "Empezá acá"; al abrir las historias se apagan los dos. Con un alumno de más de 60 días que nunca las abrió: sin
   punto. Con vencimiento próximo o plan vencido: sin punto.
4. **El punto, con un plan recién cargado por el staff:** punto en Oráculo y en la tarjeta de planes; dentro de
   Planes el del botón se apaga y al volver a la portada ya no está. Con los dos avisos: un solo punto en el
   botón y uno en cada tarjeta, y el lector de pantalla dice "Novedades: plan cargado y Empezá acá".
5. **Apertura automática:** con un alumno nuevo que terminó el onboarding, al abrir la app (sin pop-up de
   consentimiento pendiente) se abren las historias solas; con el pop-up pendiente primero sale el pop-up y las
   historias NO se abren en esa apertura si se respondió (vuelven a intentarse en la siguiente).
6. **Escritorio (riel):** mismo orden y mismo botón marcado y punto que la barra; la franja con filete en el activo.
7. **Cerrar sesión y entrar con otro alumno:** la tarjeta de planes no muestra nada del anterior.
8. **Ágora:** abre la pantalla provisoria y marca su botón.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-220-01 (resumen del plan al desloguear), T-220-04 (apertura antes del consentimiento), T-220-20 (cola de
avisos y reseña intactas) y T-220-21 (barra y riel con los mismos atributos) están cubiertos por tests con mutación.

## Self-Check: PASSED

`220-06-SUMMARY.md` y el test nuevo existen; el commit `ab9cfc282` está en `git log`; typecheck igual a la línea
de base; worktree limpio salvo este resumen, que se commitea aparte.
