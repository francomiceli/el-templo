---
phase: 222-accionables-para-el-profe
plan: 05
subsystem: api
tags: [accionables, attendance, scheduling, tenancy, roles, integracion]
requires: ["222-03", "222-04"]
provides:
  - "accionables en GET /admin/attendance/slot/:scheduleId/:date y GET /admin/scheduling/schedules/:scheduleId/detail"
  - "accionablesViewSchema declarado en las dos respuestas"
  - "gate de rol del registro del día (CHECKIN_ROSTER_ROLES) en el detalle"
affects: [222-06, 222-07]
tech-stack:
  added: []
  patterns: ["las dos rutas del diálogo solo llaman a buildAccionables", "includeCheckIns lo decide la ruta por rol"]
key-files:
  created:
    - el-templo-api/test/accionables/accionables-slot.test.ts
  modified:
    - el-templo-api/src/modules/accionables/schemas.ts
    - el-templo-api/src/modules/attendance/service.ts
    - el-templo-api/src/modules/attendance/schemas.ts
    - el-templo-api/src/modules/scheduling/service.ts
    - el-templo-api/src/modules/scheduling/routes.ts
    - el-templo-api/src/modules/scheduling/schemas.ts
    - el-templo-api/src/modules/scheduling/types.ts
key-decisions:
  - "La asistencia anterior de getSlotAttendance se carga con loadPreviousAttendanceDates (una sola fuente) y se pasa a buildAccionables como previousAttendance"
  - "El detalle (vista futura) usa el roster de reservas activas ya deduplicadas; no suma asistencias sin reserva"
metrics:
  duration: "~35 min"
  completed: 2026-12-03
requirements-completed: [ACC-01, ACC-02, ACC-03, ACC-04]
---

# Phase 222 Plan 05: Accionables en las dos rutas del diálogo Summary

Las dos rutas del diálogo de la clase (hoy o pasada, y futura) devuelven `accionables` con los grupos armados por la API, sin la lista de espera, con el registro del día solo para profes, admin y dueño, y con la deuda de tenancy de `getSlotAttendance` saldada.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `e9d182b62` | feat(222-05): accionables en la vista de hoy o pasada del diálogo |
| 2 | `93b28672c` | feat(222-05): accionables en la vista futura y gate de rol del detalle |
| 3 | `441e1b6e7` | test(222-05): accionables en las dos rutas del diálogo por HTTP |

## Qué se hizo

- `accionablesViewSchema` en `accionables/schemas.ts`, declarado como `accionables` en `slotAttendanceSchema` y `slotDetailSchema` (sin eso Fastify lo descarta).
- `getSlotAttendance`: `tenantWhere` de `bookings` y de `attendance` en las dos consultas principales (DP-16), docblock actualizado; los selects suman `isTrial` y las 4 columnas del cuestionario; las cargas por alumno (`dateOfBirth`, cuestionario, `isTrial`) quedan en un mapa interno, no se exponen. La asistencia anterior sale de `loadPreviousAttendanceDates`. El roster excluye `lista_espera` y los walk-ins entran con `isTrial: false` (DP-2). Se sacaron los imports que quedaron sin uso (`lt`, `inArray`).
- `getSlotDetail(ctx, scheduleId, date, opts)`: mismas columnas extra, roster de reservas `reservado | qr_escaneado | confirmado` ya deduplicadas, `today` con `todayForBranch`, `buildAccionables` dentro del `Promise.all` de etiquetas y Aura. Constante `ACCIONABLE_ROSTER_STATUSES`.
- La ruta `/schedules/:scheduleId/detail` calcula `includeCheckIns` con `CHECKIN_ROSTER_ROLES` (D-04, DP-8) y sigue abierta al mismo staff con `requireScheduleBranchAccess`.
- `SlotDetailView.accionables: AccionablesView`.

## Verificación

- Typecheck de la API: 0 errores. `lint:tenant`: `unlistedViolations: 0`, `DISCREPANCIAS: 0`; no avisó ninguna entrada podrida, la allowlist no se tocó.
- Greps de aceptación:
  - `tenantWhere(schema.bookings, ctx)` en `attendance/service.ts`: 7 → 8 (+1).
  - `tenantWhere(schema.attendance, ctx)` en `attendance/service.ts`: 9 → 9 (ver Desvío 1).
  - `buildAccionables(`: 1 en `attendance/service.ts` y 1 en `scheduling/service.ts`.
  - `lista_espera` en `attendance/service.ts`: 1 → 2 (+1).
  - `accionables: accionablesViewSchema`: 1 en cada `schemas.ts`.
  - `CHECKIN_ROSTER_ROLES` en `scheduling/routes.ts`: 2 (import y uso).
  - Nada bajo `modules/aura/` ni `el-templo-app/` en el diff.
- `test/accionables/accionables-slot.test.ts`: **8/8 verdes** contra MySQL real local (~34 s). Casos: hoy como coach (orden prueba/nuevo/molestia, doble grupo con su dato, walk-in dentro, lista de espera y "sin nada" afuera, orden de la lista), D-20 (contexto con el nombre del gimnasio y viñeta "Si le falta entrenamiento"), recepción y gestión sin molestia y sin "durmió" en el cuerpo, admin y dueño con molestia, vista futura como coach (prueba, vuelve "vuelve después de 22 días", molestia solo la de la espalda, sin sueño de hoy, sin lista de espera ni cancelada), futura como recepción y gestión sin molestia, futura como admin y dueño con molestia, y texto editado por el dueño visible en las dos vistas (D-13).
- Tipos de los tests (`tsconfig.test-check.json`): el comando terminó (639 líneas de base) y ninguna es de `accionables-slot.test.ts`.
- Prettier sobre todos los archivos tocados.
- `check-ins-roster.test.ts` y `roster-tag.test.ts` NO se corrieron: **quedan para CI** (regla de un archivo de integración por tarea). Tampoco `iso-01-manifiesto.test.ts`: no se agregó ninguna ruta, así que el manifiesto no cambia.

## Mutaciones (copia en el scratchpad, restauración con `cp`, nunca `git checkout`)

| # | Mutación | Resultado |
|---|---|---|
| 1+2+3 (juntas, como pide el plan) | `includeCheckIns = true` siempre en `scheduling/routes.ts`; sin el filtro de `lista_espera` en `getSlotAttendance`; sin `accionables` en `slotDetailSchema` | ROJO: 5 de 8 caen (hoy como coach, futura coach, futura recepción, futura gestión, D-13) |
| 1 (SOLA) | `includeCheckIns = true` siempre en la ruta del detalle | ROJO exacto: caen solo "futura como recepción" y "futura como gestión" (`expected [prueba, vuelve, molestia] to not include molestia`) |
| 2 (SOLA) | sacar el filtro de `lista_espera` del roster de `getSlotAttendance` | ROJO exacto: cae solo "hoy como coach" (`expected [9, 10, 12] to deeply equal [9, 12]`: la de lista de espera aparece en "nuevo") |
| 3 | schema sin `accionables` | cubierta solo por la corrida combinada: los casos de la vista futura y D-13 caen porque `accionables` llega `undefined` (no se repitió sola; la mutación 1 y la 2 sí se repitieron solas) |
| extra (SOLA) | filtro del roster de `getSlotDetail` de "activas" a "distinto de cancelado" | ROJO exacto: cae solo "futura como coach" (`expected [..., 17, ...] to not include 17`: la lista de espera entra en "vuelve") |

Todas restauradas desde la copia; `git status` quedó solo con el archivo de test nuevo antes de commitearlo.

## Deviations from Plan

**1. [Criterio del plan] El conteo de `tenantWhere(schema.attendance, ctx)` no sube**
- El plan pedía +1 en `attendance/service.ts`. Se sumó uno en la consulta de asistencias (DP-16), pero se sacó el de la consulta en línea de asistencia anterior (`prevRows`), que ahora sale de `loadPreviousAttendanceDates` (que ya lleva su `tenantWhere`). El conteo neto queda en 9 → 9. El criterio de fondo (consulta de asistencias con `tenantWhere`) se cumple; el de `bookings` sube 7 → 8 como pedía.

**2. [Rule 1 - cobertura] Casos extra a los del plan**
- Se sumaron: walk-in dentro de los grupos de la vista de hoy (DP-2), reserva de prueba cancelada afuera en la vista futura, gestión además de recepción, y admin y dueño en la vista futura. El test cuelga los datos de `beforeAll` (solo lectura) para correr en ~34 s.

**3. [Detalle del test] El nombre del gimnasio se lee de la base**
- El contexto de "prueba" se compara con `Es su primera vez en ${tenants.name}.` en vez de con "El Templo" fijo, para no depender de cómo se llame el gimnasio 1 en la base de test.

## Decisiones de diseño menores (opción conservadora)

- La vista futura (`getSlotDetail`) usa solo las reservas activas, tal como pide el plan; una clase de HOY pedida por esa ruta no suma a quienes vinieron sin reserva (la vista de hoy es la ruta de asistencia). El admin usa una u otra según el día, así que no hay hueco.

## Dudas para Franco

Ninguna nueva.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-222-15 y T-222-16 mitigados (`includeCheckIns` por rol en las dos rutas; test con recepción y gestión que busca "durmió" y "molestia moderada" en todo el cuerpo; mutación 1 vista en rojo). T-222-17 mitigado (`tenantWhere` de `bookings` y `attendance` en las consultas principales, `lint:tenant` 0). T-222-18 aceptado: sin cambios.

## Self-Check: PASSED

- Archivos: `accionables-slot.test.ts` existe; los 7 archivos de `src` modificados están en los commits.
- Commits `e9d182b62`, `93b28672c` y `441e1b6e7` presentes en `feat/222-accionables`.

## Verificación del orquestador

Regresión de las rutas del diálogo, local y uno por vez: `check-ins-roster` 11/11, `roster-tag` 5/5, `horarios-roster-aura` 5/5, `wellhub/horarios-roster` 5/5, `attendance-cross-tenant` 11/11, `gifts-coach` 30/30, `manual-presence` 8/8. Typecheck de la API: 0.
