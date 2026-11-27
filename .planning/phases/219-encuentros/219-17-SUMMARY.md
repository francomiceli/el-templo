---
phase: 219-encuentros
plan: 17
subsystem: admin
tags: [encuentros, admin, quasar, roles, panel]
requires: ["219-14", "219-16"]
provides:
  - COMUNIDAD_ENCUENTROS_ROLES y COMUNIDAD_ENCUENTROS_WRITE_ROLES
  - pestaña 'encuentros' en COMUNIDAD_TABS / COMUNIDAD_TAB_NAMES
  - EncuentroAnotadosDialog.vue
  - EncuentroPanel.vue
affects: ["219-18"]
key-files:
  created:
    - el-templo-admin/src/components/comunidad/EncuentroAnotadosDialog.vue
    - el-templo-admin/src/components/comunidad/EncuentroPanel.vue
  modified:
    - el-templo-admin/src/constants/comunidad.ts
    - el-templo-admin/src/config/templo-config.ts
    - el-templo-admin/src/constants/encuentros-copy.ts
requirements-completed: [EVT-01, EVT-04]
completed: 2026-11-27
---

# Fase 219 Plan 17: roles, panel lateral y diálogo de anotados Summary

Roles de la pestaña Encuentros (D-19), panel lateral con ver anotados, editar, sumar fechas y cancelar, y diálogo de anotados que sirve tanto "Asisto" como reservables. Sin montar: el plan 18 los usa.

## Qué se hizo

- **Roles:** `COMUNIDAD_ENCUENTROS_ROLES = ['owner','admin','admin_sede']` y `COMUNIDAD_ENCUENTROS_WRITE_ROLES = ['owner','admin']`; el primero entra al filtro de `COMUNIDAD_ROLES`. `COMUNIDAD_TABS.encuentros` y `COMUNIDAD_TAB_NAMES` suman la pestaña (`ComunidadPage` solo muestra las que el rol ve, así que todavía no aparece nada hasta el plan 18).
- **`EncuentroAnotadosDialog.vue`** (`modelValue`, `encuentro`): "Asisto" usa `attendees(id)` (ocultos con `visibility_off` y tooltip); reservable usa `slotDetail(scheduleId, date)` y mapea reservado / QR escaneado / confirmado a anotados y `lista_espera` a espera. Estados cargando, error con "Reintentar" y vacío; `loadSeq` descarta respuestas viejas.
- **`EncuentroPanel.vue`** (`selected`, `upcomingItems`, `canWrite`, `today`; emite `select`, `edit(detail)`, `changed`): estado vacío con los próximos, contador, acciones según permiso, "Sumar fechas" con `q-popup-proxy` + `q-date multiple`, y cancelación con confirmación. Sin `canWrite`: solo "Ver anotados" y "Solo gerencia crea y edita encuentros.".
- **Copy** (`encuentros-copy.ts`): `attendeesDialogTitle`, `cancelConfirmMessageReservable`, `waitlistCaption`.

## Commits

- `9d6a3d6f1` feat(219-17): roles de la pestaña Encuentros y anotados de una fecha
- `61abeec00` feat(219-17): panel lateral de encuentros con sus acciones

## Verificación

- eslint 0 en los 5 archivos; Prettier aplicado.
- vue-tsc del admin: 38 (igual a la base; comparado por archivo y código, sin diferencias). No se escribieron tests nuevos (no hay lógica pura nueva: las reglas ya están en `encuentro-wizard.ts` / `encuentro-calendar.ts`).

## Deviations from Plan

Ninguno de fondo. Detalle de decisiones menores:

- En un reservable el texto de la confirmación de cancelar NO dice "se avisa a los N que pusieron Asisto" (el servidor no avisa nada, `notified` 0): usa `cancelConfirmMessageReservable`. La nota "Al cancelar se avisa a quienes pusieron Asisto" del panel solo sale en modo asisto.
- En el diálogo de un reservable, `cancelado` y `no_show` no cuentan como anotados (conservador); un reservable con horario borrado (`scheduleId` null) muestra el vacío.
- "Sumar fechas" excluye todas las fechas del grupo, también las canceladas; el tope de 6 cuenta solo las activas (`groupSize`).
- `serverMessage` queda duplicado en el panel y en el wizard (3 líneas); no se extrajo para no tocar el wizard.

## Known Stubs

El texto vacío del panel ("Elegí un encuentro del calendario…") sigue [BORRADOR] del UI-SPEC.

## Self-Check: PASSED

Archivos y commits verificados.
