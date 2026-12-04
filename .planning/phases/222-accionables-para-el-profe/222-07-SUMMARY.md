---
phase: 222-accionables-para-el-profe
plan: 07
subsystem: admin
tags: [accionables, admin, SlotDetailDialog, MemberTags, sketch-053]
requires: ["222-05", "222-06"]
provides:
  - "SlotDetailDialog: lista de la clase por grupos de accionables en la vista de hoy/pasada y en la futura"
  - "Botón Ocultar/Mostrar viñetas con la preferencia guardada en el servidor"
  - "MemberTags sin antigüedad, con hideSegment"
affects: [222-08]
tech-stack:
  added: []
  patterns: ["pseudo-bloque 'espera' en el mismo v-for para no duplicar la fila de asistencia"]
key-files:
  created: []
  modified:
    - el-templo-admin/src/components/scheduling/MemberTags.vue
    - el-templo-admin/src/components/scheduling/SlotDetailDialog.vue
key-decisions:
  - "La lista de espera de la vista de hoy es un bloque más ('espera', gris, sin viñetas) del mismo v-for: la fila se escribe una sola vez"
  - "El dato del grupo (accionable-detail) va justo debajo del nombre y ANTES de la línea de hora/Reservado, como en A-ver.png"
metrics:
  duration: "~30 min"
  completed: 2026-12-03
requirements-completed: [ACC-01, ACC-02, ACC-03, ACC-04]
---

# Phase 222 Plan 07: Lista de la clase por accionables Summary

El diálogo de la clase muestra a los alumnos agrupados por lo que el profe tiene que hacer con cada uno (Sesión de prueba, Para celebrar, Nuevo, Vuelve tras ausencia, Molestia o mal día, y "El resto" al final), tanto en la vista de hoy o pasada como en la futura, con un botón para ocultar las viñetas que guarda la preferencia.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `fecf6f377` | feat(222-07): vista de hoy de la clase por grupos de accionables y botón de viñetas |
| 2 | `f05971a16` | feat(222-07): vista futura de la clase con las reservas por grupos de accionables |

## Cómo quedó cada vista (contra `capturas/A-ver.png`)

- **Hoy o pasada:** un `<AccionableGroup>` por bloque de `todayDisplayBlocks` (grupos de la API en orden D-02, "El resto", y al final "Lista de espera" si hay). La fila es la de siempre (check de asistencia, nombre clickeable, Wellhub, Invitación, `MemberTags`, ✦ Aura, hora o "Reservado", botones de marcar, cancelar reserva, regalo de Aura y quitar asistencia). Cambios en la fila: sin badge PRUEBA, sin líneas 🎂/🎉, sin chips del registro del día; el dato del grupo (`detail`) va debajo del nombre, antes de la hora/"Reservado", como en la captura. Quien está en dos grupos sale en los dos con el dato de cada uno.
- **Futura:** "Se restaurarán al reactivar", los mensajes de vacío y la "Lista de Espera" quedan como estaban. "Reservados" y "Sesiones de Prueba" se reemplazaron por un `v-for` de `futureBlocks` con una sola plantilla de fila (nombre, dato del grupo, `MemberTags`, Aura, Visita · Sede, Wellhub, Invitación; a la derecha estado y eliminar con su tooltip de Wellhub). Sin badge PRUEBA y sin los encabezados "Reservados (n)" / "Sesiones de Prueba (n)".
- **Botón de viñetas:** a la derecha de la línea de contadores (`q-space`), `flat dense no-caps size=sm`, solo si hay algún grupo que no sea "El resto" en la vista activa. Cambio optimista sobre `authStore.user.accionablesHideBullets`, `saveHideBullets`, y si falla vuelve al valor anterior, `log.error` y aviso "No se pudo guardar la preferencia" (T-222-23).
- **Pseudo-bloque "espera" (confirmado):** `type TodayBlockKey = RosterBlockKey | 'espera'`, `todayDisplayBlocks` lo agrega al final con la lista de espera, y `blockStyleKey('espera')` devuelve `'resto'` (gris, sin contexto ni viñetas). No se creó `SlotMemberRow.vue` ni se tocó `accionables-view.ts`.

## Verificación

- eslint 0 y prettier ok en `SlotDetailDialog.vue` y `MemberTags.vue`.
- `vue-tsc`: **42 líneas con `error TS`**, igual que la línea base; ninguna de `SlotDetailDialog|MemberTags|AccionableGroup|accionables`.
- Test del admin `accionables-view.test.ts`: 17/17 verdes.
- Greps de aceptación, todos en el valor pedido:
  - `seniority` en MemberTags 0; `:seniority` en el diálogo 0.
  - `CheckInChips` 0, `birthdayLabel|anniversaryLabel` 0, `isTrialMember` 0 (y `trialBookingIds` borrado) en el diálogo; `CheckInChips.vue` sigue existiendo.
  - `<AccionableGroup` 2 usos (hoy y futura), `saveHideBullets` 1.
  - `quickCheckIn(member)` 1, `confirmRemoveCheckIn(member)` 1, `<AttendanceGiftAction` 1: la fila de hoy está una sola vez.
  - `block in todayDisplayBlocks` 1, `attendanceRows` 0, `SlotMemberRow.vue` no existe.
  - `label="PRUEBA"` 0, `Sesiones de Prueba` 0, `Se restaurarán al reactivar` 1, `Lista de Espera` 2, `futureBlocks` 3, `todayBlocks` 3. `v-html` 0, `console.` 0.
- Ningún archivo fuera de `files_modified` cambió.

## Mutaciones

No hay mutaciones que correr: el plan no agrega tests (el admin no tiene tests de componentes; la lógica pura está en `accionables-view.ts`, ya mutada en el plan 06). La única red es lint, `vue-tsc` y los greps de aceptación. **Lo que NO se probó:** no se abrió el diálogo en un navegador, así que la comparación con `A-ver.png` es por lectura de la plantilla y de `AccionableGroup.vue`, no por captura. Queda para el UAT del plan 08.

## Deviations from Plan

**1. [Rule 1 - Bug de tipos] `hasActionableGroups` con una unión de listas**
- **Found during:** Tarea 1 (`vue-tsc`, error TS2345 en el diálogo).
- **Issue:** `hasActionableGroups(isPastOrToday ? todayBlocks : futureBlocks)` junta dos `RosterBlock<T>[]` de `T` distinto y no compila.
- **Fix:** un ternario que llama a la función con cada lista por separado.
- **Files modified:** `SlotDetailDialog.vue`. **Commit:** `fecf6f377`.

**2. [Detalle] Reseteo de `attendanceAccionables`**
- Además de cargarlo en `loadAttendance`, se pone en `null` cuando `refreshAll` vacía `attendanceList` (vista futura), para no dejar grupos viejos al volver a una clase de hoy.

**3. [Detalle] Posición del dato del grupo**
- El plan dice "debajo del nombre"; se puso antes de la línea de hora/"Reservado" (como en la captura), no al final de la fila.

## Comportamiento conocido (revisión 1, NO resuelto acá; va a "Para decidir" de `222-UAT.md`)

La API deja la lista de espera fuera de los grupos (DP-2), así que `isInGroup(..., 'nuevo', ...)` da false para quien está en espera y su `MemberTags` muestra la asistencia (Óptima/Regular/Alerta/Ausente) aunque sea nuevo. Pasa en las dos vistas. Antes lo ocultaba la antigüedad "nuevo"; D-14 la saca. Arreglarlo pide que la API clasifique también a la lista de espera (plan 05). Es poco frecuente.

## Dudas para Franco

- En la vista futura, "Reservados (n)" y "Sesiones de Prueba (n)" desaparecen; el contador por grupo los reemplaza. Si querés conservar un total de reservas, ya está en la línea de contadores de arriba (`n/max reservas`).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-222-21: el admin solo dibuja `accionables` de la API (no calcula "Molestia"). T-222-22: interpolación de Vue, `v-html` 0. T-222-23: cambio optimista con vuelta atrás y aviso.

## Self-Check: PASSED

- Archivos modificados presentes; commits `fecf6f377` y `f05971a16` en `feat/222-accionables`.
