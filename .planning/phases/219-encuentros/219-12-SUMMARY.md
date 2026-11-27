---
phase: 219-encuentros
plan: 12
subsystem: app
tags: [vue, quasar, encuentros, push, router]
requires:
  - phase: 219-encuentros (planes 09, 10, 11)
    provides: store de encuentros, useEncuentroActions, encuentro-view.ts, AttendeesSheet generalizada
provides:
  - Página `/encuentros/:id` (`name: 'encuentro'`) con barra de acciones fija
  - `resolveTapRoute` que abre la página desde un aviso (`^/encuentros/\d+$`)
  - Íconos de la bandeja para los 6 avisos de encuentros
affects: [219-13 (Reservas lee ?fecha=&horario=), 221 (Comunidad)]
tech-stack:
  added: []
  patterns: [barra fija en q-page-sticky, recarga silenciosa tras cada acción]
key-files:
  created:
    - el-templo-app/src/pages/EncuentroPage.vue
    - el-templo-app/src/components/EncuentroActionBar.vue
  modified:
    - el-templo-app/src/boot/push-notifications.ts
    - el-templo-app/src/boot/__tests__/push-tap.test.ts
    - el-templo-app/src/utils/notifications-view.ts
    - el-templo-app/src/utils/__tests__/notifications-view.test.ts
    - el-templo-app/src/router/routes.ts
    - el-templo-app/src/layouts/MainLayout.vue
key-decisions:
  - "La ruta de encuentro gana sobre el destino de sección en resolveTapRoute, pero solo con la forma exacta /encuentros/<dígitos>"
  - "La baja no se ofrece cuando el encuentro ya empezó (el servidor la rechazaría con ENCUENTRO_EMPEZADO)"
  - "Altura de la barra para el espacio inferior por estado (128 con nota, 96 sin), sin medir con ResizeObserver"
requirements-completed: [EVT-02, EVT-03, EVT-05, EVT-04]
duration: 40min
completed: 2026-11-27
---

# Fase 219 Plan 12: Página del encuentro Summary

**Página `/encuentros/:id` de la app con portada, quiénes van, otras fechas y barra fija de acciones (Asisto, Vas, lista de espera, Reservar), más los avisos que la abren sin romper la app vieja.**

## Tareas

| Tarea | Commit | Qué |
| --- | --- | --- |
| 1 | `dab1631da` | `resolveTapRoute` con `ENCUENTRO_ROUTE_RE`, 6 íconos en `KIND_ICONS`, ruta `encuentro`, `isEncuentroPage` en `MainLayout` (7 casos de push y 1 de íconos, en RED antes) |
| 2 | `3d219b46b` | `EncuentroPage.vue` y `EncuentroActionBar.vue` |

## Detalles de implementación

- `resolveTapRoute`: orden nuevo = WhatsApp, ruta `/encuentros/<n>`, sección conocida, `route`, `/mi-templo`. Probado con id no numérico, `..`, barra final, query y URL absoluta (todos caen a la sección).
- La página carga con `store.loadDetail(id)` y un `requestSeq`; recarga por `watch` del `:id` (cambio de fecha con `router.replace`) y, en silencio, después de CUALQUIER acción (`onAttend`, `onLeave` salvo `'cancelled'`). 404 (por status o `ENCUENTRO_NO_ENCONTRADO`) manda a "ya no está disponible"; red o 5xx a "No pudimos cargar..." con Reintentar; una recarga silenciosa fallida deja lo que se veía.
- Hoja: Asisto usa `{ kind: 'encuentro' }`; reservable usa `{ kind: 'slot' }` con el `scheduleId` (sin hoja si `listAvailable` es falso o no hay horario). `@attend` va a `actions.attend`, `@reserve` a `actions.goToReservas`.
- Barra: `q-page-sticky position="bottom" expand` dentro del `q-page`; cuerpo con `padding-bottom: calc(var(--enc-bar-h) + 24px)`; el `safe-area-inset-bottom` se suma solo con ancho >= 768 (misma regla que `isDesktop` de `MainLayout`, que es cuando no hay `q-footer`).
- "Otras fechas": `allDateChips(e)` filtrado a la actual más las que no pasaron (`todayInTz(e.timezone)`); la actual es un `span` con `aria-current`, las demás son botones.

## Verificación

- vitest `push-tap` y `notifications-view`: 59/59 en verde (los 3 casos nuevos fallaron antes de implementar).
- vue-tsc de la app: 20 errores, idénticos por archivo y código a la corrida previa a los cambios (línea de base).
- eslint 0 y prettier sobre los 8 archivos tocados.
- Greps de aceptación: `ENCUENTRO_ROUTE_RE` antes de `app_section`; 6 claves `encuentro_` en `notifications-view.ts`; un solo `router.replace`; un `q-page-sticky position="bottom"`; sin `position: fixed` en la barra; `destructive: true` en `useEncuentroActions.ts`; sin textos sueltos en el template.

## Deviations from Plan

### Auto-fixed Issues

None. Sin desvíos de correctitud.

### Ajustes menores respecto del texto del plan

- El `EncuentroPage.vue` provisorio del Task 1 fue necesario (la ruta importa el archivo dinámicamente y vue-tsc lo resuelve), y el Task 2 lo reemplazó.
- La página no usa `changeNotice` + `previousName` tachado (eso es de la tarjeta); la banda de aviso usa `title` y `detail`, como pide el UI-SPEC.
- Para `listReason === 'sin_plan'` (no descripto en la Pantalla 2) se muestra `noPlanNotice(n)` con ícono de candado, igual que la hoja.
- Sin test de componente de la página: la app no tiene harness de montaje de páginas y la lógica pura ya está cubierta en `encuentro-view.test.ts`.

## Known Stubs

None.

## Threat Flags

None. T-219-45 (ruta exacta, con tests de `..` y no numérico), T-219-46 (404 indistinguible), T-219-47 (`mapsUrlFor` con `encodeURIComponent`) y T-219-48 (confirmación destructiva persistente de `useEncuentroActions`) quedan mitigadas.

## Pendiente para planes siguientes

- Plan 13: Reservas debe leer `?fecha=&horario=` (el botón "Reservar" y "Ver en Reservas" ya los mandan).
- UAT visual en dispositivo: ficha de fecha sobre la portada con safe-area, y que la barra quede encima del `q-footer`.

## Self-Check: PASSED

- Archivos creados y modificados existen y están commiteados (`git status --short` vacío).
- Commits `dab1631da` y `3d219b46b` en el historial.
