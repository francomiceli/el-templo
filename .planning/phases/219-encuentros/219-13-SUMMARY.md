---
phase: 219-encuentros
plan: 13
subsystem: app
tags: [reservas, deep-link, encuentros, vue, quasar]
requires: ["219-12"]
provides:
  - parseReservasDeepLink / deepLinkWeekAndDay (util puro)
  - Reservas ubica sede, semana, día y horario desde ?fecha=&horario=&sede=
affects: [reservas, encuentros]
key-files:
  created:
    - el-templo-app/src/utils/reservas-deep-link.ts
    - el-templo-app/src/utils/__tests__/reservas-deep-link.test.ts
  modified:
    - el-templo-app/src/pages/ReservasPage.vue
    - el-templo-app/src/composables/useEncuentroActions.ts
key-decisions:
  - "Un salto con fecha domingo se ignora entero (ni sede ni resalte)"
  - "La sede de la query solo se aplica si está en getBranches() del alumno multisede"
  - "El salto no actúa en modo prueba, semana gratis de socio ni sin plan (esos caminos retornan antes de la grilla)"
requirements-completed: [EVT-04]
duration: 20 min
completed: 2026-11-27
---

# Phase 219 Plan 13: Salto a Reservas Summary

Reservas entiende `?fecha=&horario=&sede=`: elige sede, semana y día, lleva la card del horario a la vista con un anillo terracota de 2 s y limpia la query, sin reservar sola.

## Tareas

| Tarea | Commit | Resumen |
| --- | --- | --- |
| 1 | 6b2ca7f5c | `parseReservasDeepLink` y `deepLinkWeekAndDay`, 12 tests |
| 2 | 5732e38fd | `ReservasPage.vue` + sede en `goToReservas` |

## Qué cambió en ReservasPage

- `onMounted` lee la query ANTES de cualquier `await` y hace `router.replace({ name: 'reservas', query: {} })` apenas la lee (solo si la query no está vacía: sin query nada cambia).
- Sede: se aplica solo si está entre `branches` (alumno multisede); si no, la del perfil como siempre. Semana y día se asignan antes de la primera carga; `needsExplicitGridLoad` sigue decidiendo si se pide la grilla a mano (una sola vez).
- `deepLinkWeekPinned`: `loadGrid` al adoptar la zona horaria de la sede realinea semana y día a "hoy"; con el salto eso pisaba la semana elegida. El flag lo salta una sola vez (se baja en `finally`). Sin salto vale `false`: comportamiento idéntico al de hoy.
- El resalte corre al final de `loadGrid`, después del `finally` (con `loading` en `false` y la grilla pintada): `nextTick` + `querySelector('[data-schedule-id]')` + `scrollIntoView` (`auto` con `prefers-reduced-motion`) + `highlightedScheduleId` 2000 ms. Timer limpiado en `onBeforeUnmount`.
- `data-schedule-id` y la clase `slot-card--highlight` en las TRES plantillas (socio, prueba y beneficio). No se tocó `onSlotTap`, `onTrialSlotTap`, `onPartnerSlotTap` ni la lógica de reservar/cancelar.

## Verificación

- vue-tsc app: 20 errores, los mismos de la línea de base, ninguno en archivos tocados.
- eslint 0 y Prettier limpio en los 4 archivos.
- vitest `reservas-deep-link` (12) y `reservas-initial-load` (5): verdes.
- Criterios de aceptación: 3 `:data-schedule-id="slot.id"`, `router.replace` presente, `slot-card--highlight` en template y estilos con bloque `prefers-reduced-motion`, diff sin tocar `reserveSlot|onSlotTap|cancelBooking`.

## Deviations from Plan

**1. [Menor] Orden del TDD.** El test y el util se escribieron juntos y la primera corrida ya fue verde (sin paso RED separado); un solo commit `feat` como pide el plan.

**2. [Rule 1 - Bug previsto] Realineo de zona horaria.** El plan no lo menciona: sin `deepLinkWeekPinned`, en una sede con zona distinta de la de arranque (Barcelona) el salto perdía la semana.

**3. Plantillas.** La clase se escribe literal en cada plantilla (`{ 'slot-card--highlight': highlightedScheduleId === slot.id }`) en vez de un helper, para que el criterio de aceptación la encuentre en el template.

## Decisiones propias

- Domingo en la query: se ignora todo el salto (la sede tampoco se aplica), la opción conservadora.
- Un `?sede=` inválido o no permitido no anula el salto: se usa la sede del perfil.
- La query se limpia aunque el salto no sea válido (cualquier query no vacía), para no dejar basura en la URL.
- El resalte con sede de otra zona horaria no tiene cobertura automatizada: UAT en dispositivo.

## Known Stubs

Ninguno.

## UAT pendiente

En dispositivo: desde un encuentro reservable, "Reservar" y "Ver en Reservas" aterrizan en la sede, semana y día correctos con el anillo terracota 2 s; alumno de otra sede y fecha de otra semana; Reservas sin query igual que antes.

## Self-Check: PASSED

- 6b2ca7f5c y 5732e38fd existen en `feat/comunidad-2`; los 4 archivos existen.
