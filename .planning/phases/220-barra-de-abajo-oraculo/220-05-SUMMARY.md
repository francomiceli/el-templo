---
phase: 220-barra-de-abajo-oraculo
plan: 05
subsystem: app (el-templo-app)
tags: [oraculo, agora, rutas, textos, volver, tests]
requires: ["220-01", "220-02", "220-04"]
provides:
  - modulo agora (pantalla provisoria, ruta `agora`, manifiesto registrado en boot/modules.ts)
  - enlace "Oráculo" arriba de Planes (router-link a la portada)
  - flecha de Tus músculos con texto accesible "Volver a Oráculo" y función volverAOraculo
  - historias y Perfil sin los nombres de las pestañas viejas
affects: ["220-06", "220-07"]
tech-stack:
  added: []
  patterns: ["ruta del módulo atada por test a las constantes de la barra", "test de lectura del .vue/.ts como texto sin comentarios"]
key-files:
  created:
    - el-templo-app/src/modules/agora/pages/AgoraPage.vue
    - el-templo-app/src/modules/agora/routes.ts
    - el-templo-app/src/modules/agora/index.ts
    - el-templo-app/src/modules/agora/__tests__/agora-module.test.ts
    - el-templo-app/src/modules/anatomy/pages/__tests__/tu-cuerpo-back-source.test.ts
    - el-templo-app/src/modules/guia/__tests__/empeza-aca-content.test.ts
    - el-templo-app/src/pages/__tests__/profile-plan-row-source.test.ts
  modified:
    - el-templo-app/src/boot/modules.ts
    - el-templo-app/src/modules/plan/pages/PlanesPage.vue
    - el-templo-app/src/modules/plan/pages/__tests__/planes-page-source.test.ts
    - el-templo-app/src/modules/anatomy/pages/TuCuerpoPage.vue
    - el-templo-app/src/pages/ProfilePage.vue
    - el-templo-app/src/modules/guia/empeza-aca-content.ts
    - el-templo-app/src/modules/training/pages/GuiaPage.vue
requirements-completed: [NAV-01, NAV-03, NAV-04]
metrics:
  tasks: 3
  files: 14
  completed: 2026-11-30
---

# Fase 220 Plan 05: Ágora provisoria, vueltas a Oráculo y textos viejos

Ágora tiene pantalla y dirección (`/agora`, ruta `agora`) antes de que la barra cambie; desde Planes y desde
Tus músculos se vuelve a la portada de Oráculo; y las historias y Perfil ya no nombran las pestañas "Guía" y
"Planes". `MainLayout.vue` y `src/router/routes.ts` no se tocaron (la barra es del plan 06).

## Commits

- `2a5625131` feat(220-05): pantalla provisoria de Ágora y su ruta
- `a62137c49` feat(220-05): volver a Oráculo desde Planes y desde Tus músculos
- `cd50c2705` test(220-05): textos que nombraban Guía y Planes (RED: 6 casos rojos)
- `35402daa5` feat(220-05): Perfil y las historias nombran Oráculo (GREEN)

## Verificación

- Typecheck (`vue-tsc`, comando de pares): tras cada una de las tres tareas la salida es IGUAL al bloque "Pares"
  de `220-TYPECHECK-BASELINE.md` (20 errores, 11 pares, ningún par nuevo; `diff` vacío).
- Tests nuevos verdes: `agora-module` 12, `planes-page-source` 11 (5 nuevos), `tu-cuerpo-back-source` 5,
  `empeza-aca-content` 7, `profile-plan-row-source` 3; `planes-view` 23 verde sin tocarlo. Corrida de las
  carpetas tocadas (`agora`, `plan`, `anatomy`, `guia`, `pages`, `nav-tabs`, `training/__tests__`): 19 archivos,
  343 tests verdes.
- eslint sobre todos los archivos tocados: 0 errores. Prettier `--check` limpio.
- Chequeo de estilos (`220-scss-check.cjs`): `OK` para `AgoraPage.vue`, `PlanesPage.vue`, `TuCuerpoPage.vue`,
  `ProfilePage.vue` y `GuiaPage.vue`.
- Greps de aceptación: `grep -rn --exclude-dir=__tests__ "auto_stories\|groups" src/modules/agora` vacío;
  `grep -rn "Ver en Planes\|Ver la Guía\|Volver a la Guía\|volverALaGuia" src --include=*.vue --include=*.ts |
  grep -v __tests__` vacío; `grep -n "Guía" TuCuerpoPage.vue` vacío (comentarios incluidos).
- El diff de `GuiaPage.vue` toca solo comentarios. El diff del plan no incluye `MainLayout.vue`,
  `src/router/routes.ts`, `planes-view.ts`, `TuPlanCard.vue`, `GuiaHomePage.vue`, `notification-categories.ts`,
  `today-card.ts`, `destinations.ts`, `package.json` ni lockfiles. El diff de la plantilla de `PlanesPage.vue`
  agrega solo el bloque del enlace.

## Mutaciones probadas (todas pusieron tests en rojo y se revirtieron desde una copia guardada antes de mutar)

`agora-module`:
- `path: 'agora-x'` en la ruta: rojo "el path es la dirección de la barra".
- `<button>` en la pantalla: rojo "no hay nada tocable".
- ícono escrito como `'groups'` en vez de `navTabIcon('agora')`: rojo "el ícono sale de la lista de botones".
- quitar `registerAgora(router)` de `boot/modules.ts`: rojo "se registra en el router".
- "Muy pronto" escrito a mano en la plantilla: rojo "los textos salen de las constantes".

`planes-page-source` y `tu-cuerpo-back-source`:
- enlace movido adentro del `<template v-if="view.tuPlan === 'show' …">`: rojo "va ANTES de Tu plan".
- `v-if="today"` en el enlace: rojo "no depende de ningún v-if".
- "Oráculo" escrito a mano: rojo. `{ name: 'guia' }` en el destino: rojo (por nombre de ruta de la portada).
- `aria-label="Volver a la Guía"` de vuelta: 2 rojos. `router.push({ name: 'guia' })` en la flecha: rojo.

`empeza-aca-content` y `profile-plan-row-source`:
- `routeName: 'guia'` en el `secondaryCta`: rojo. Rótulo `Planes` de vuelta: 2 rojos. Etiqueta "Ver la Guía": 2 rojos.
- "Ver en Planes" de vuelta en Perfil: rojo. Fila de Perfil apuntando a `guia-inicio` en vez de `/planes`: 3 rojos
  (la fila `to="/planes"` deja de encontrarse).

## Desvíos / decisiones

- Ninguno respecto del plan ni del contrato. Detalles de implementación:
  - `AgoraPage.vue` importa `brand` y `premium-card` como pedía el plan, aunque solo usa tokens `$pd-*`
    (`brand` queda sin uso hoy; es inofensivo y evita sorpresas si la 221 suma `$brand-*`).
  - `routes.ts` de Ágora usa `AGORA_ROUTE_NAME` para el nombre y escribe el path como texto `'agora'` (sin barra).
  - `src/pages/__tests__/` no existía: se creó con el test de Perfil (vitest lo toma sin cambiar la configuración).
  - Perfil: se reescribió también el comentario de `ProfilePage.vue` que decía "la Guía ya tiene su propio tab
    en el nav" (ahora: las historias viven en Oráculo). El de "viven en Planes" se dejó (sigue siendo el nombre
    de esa pantalla).
  - `empeza-aca-content.ts`: se sumó al comentario de cabecera la línea de la revisión de la fase 220 con los
    dos textos marcados [BORRADOR].

## Sorpresas del código existente

- Nada consume la lista `modules` exportada por `boot/modules.ts` (ni `MainLayout.vue` ni otro archivo): sumar
  `agoraManifest` ahí no agrega ningún botón. La barra la arma el plan 06 con `NAV_TABS`.
- Los enlaces existentes a las historias (`{ name: 'guia' }` con `?slide=`, `INTRO_AUTO_OPEN_ROUTE`,
  `GuiaHomePage`) y a `/planes` desde otras pantallas no se tocaron.
- Con el botón secundario del cierre apuntando a `guia-inicio`, la rama `routeName === route.name` de
  `onCtaClick` ya no se usa hoy; se dejó en su lugar, con el comentario actualizado.

## Known Stubs

- `AgoraPage.vue` es provisoria a propósito (D-16): sin datos ni lógica, con "Muy pronto". La reemplaza entera la
  fase 221; no llega a las tiendas así (D-05, T-220-19).

## Threat Flags

Ninguno: la única ruta nueva (`/agora`) cuelga del layout protegido con `requiresAuth` (T-220-16, test) y no
muestra datos.

## Para los planes siguientes

- Plan 06: la barra y el riel tienen que usar `NAV_TABS`/`buildNavTabs`; la ruta `agora` ya existe, así que el
  botón Ágora no lleva a "página no encontrada". Después de ese plan, el grep de aceptación de textos viejos
  (`Ver en Planes`, `Ver la Guía`, `Volver a la Guía`) sigue siendo vacío en `src/` fuera de `__tests__`.

## Self-Check: PASSED

- Archivos creados: los 7 existen (`agora/{pages/AgoraPage.vue,routes.ts,index.ts,__tests__/agora-module.test.ts}`,
  `tu-cuerpo-back-source.test.ts`, `empeza-aca-content.test.ts`, `profile-plan-row-source.test.ts`).
- Commits: `2a5625131`, `a62137c49`, `cd50c2705`, `35402daa5` existen en `feat/comunidad-2`.
