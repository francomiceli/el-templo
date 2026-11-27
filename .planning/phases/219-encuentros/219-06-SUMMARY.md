---
phase: 219-encuentros
plan: 06
subsystem: api
tags: [fastify, drizzle, encuentros, visibilidad, comunidad]
requires:
  - phase: 219-encuentros (plan 05)
    provides: inscripción, `loadEncuentroWithGroup`, `liveCountsByEncuentro`, rutas del alumno
provides:
  - GET /api/members/encuentros/next, /:id y /:id/attendees
  - EncuentrosMemberReadService (getNext, getDetail, getAttendees)
  - loadEncuentroGoers y buildEncuentroAttendees (visibilidad de la 218)
affects: [219-11, 219-12, 219-13]
tech-stack:
  added: []
  patterns: ["lista de quiénes van con la misma regla que Reservas", "404 indistinguible", "schema de respuesta con strictObject"]
key-files:
  created:
    - el-templo-api/src/modules/encuentros/attendees.ts
    - el-templo-api/src/modules/encuentros/member-read-service.ts
    - el-templo-api/test/encuentros/member-read.test.ts
  modified:
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/src/modules/encuentros/member-routes.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
key-decisions:
  - "previousName solo viaja junto con `change` (quien está anotado y antes del inicio)"
  - "Un cancelado ya empezado da 404 aunque la persona tenga inscripción viva"
  - "En un reservable waitlistCount de la página es 0 (la espera la gestiona Reservas)"
requirements-completed: [EVT-03, EVT-06, EVT-04]
duration: 55min
completed: 2026-11-27
---

# Phase 219 Plan 06: Lecturas del alumno Summary

**Próximo encuentro, página con caras y otras fechas, y lista de quiénes van, con las reglas de visibilidad de la 218 y un 404 indistinguible para lo ajeno.**

## Accomplishments

- `attendees.ts`: `loadEncuentroGoers` (inscripciones `asiste` de cuentas vivas con `users`, `branches` y `member_profiles`, todo con `tenantWhere`) y `buildEncuentroAttendees` (`listAccess` + `appearsInAttendees`, quien mira primero, foto y Aura en `Promise.all`, `hiddenCount` sobre la lista completa). Acepta `state` opcional para no repetir `getViewerCommunityState`.
- `member-read-service.ts`: `getNext` (candidatas por `JSON_CONTAINS` o inscripción viva, filtro en memoria), `getDetail`, `getAttendees` y `buildView` con el contrato completo de `MemberEncuentro`. Consultas en lote: una de conteos, una de cupos, una de inscripciones del que mira por grupo.
- `schemas.ts`: tipos `MemberEncuentro`, `MemberEncuentroFace`, `EncuentroAttendeesView` y los schemas `memberNextSchema`, `memberDetailSchema`, `memberAttendeesSchema` con todos los campos declarados.
- Rutas `GET /next` (antes de `/:id`), `GET /:id`, `GET /:id/attendees` (con `RATE_LIMITS.attendees` y `attendeesPerUser`). Manifiesto 615 -> 618.
- Test de integración con 13 casos: 13/13 verdes (134 s).

## Task Commits

1. Task 1: `0793ddcba` feat(219-06): lista de quiénes van de un encuentro
2. Task 2: `06c2b5010` feat(219-06): lecturas del alumno (próximo, página y quiénes van)
3. Task 3: `11bc5adee` test(219-06): lecturas del alumno y visibilidad

## Verificación

- `tsc --noEmit` API: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- `tsc -p tsconfig.test-check.json` (8 GB): sin líneas de `test/encuentros`, `tenant-manifest` ni `iso-01` (la base ajena sigue en 639 líneas).
- `test/encuentros/member-read.test.ts`: 13/13 verdes en local. No se corrió `iso-01-manifiesto` (queda para CI; el baseline pasó a 618).

## Deviations from Plan

1. **[Rule 3 - Alcance] `reservableSlotCounts` en lugar de `countSlotBookings`.** La función del plan 04 usa la misma condición de reserva vigente y además trae el cupo efectivo, en una sola consulta por todas las fechas del grupo. El grep `countSlotBookings` del `<verify>` de la tarea 2 no coincide en `member-read-service.ts` (el conteo es el mismo número que muestra la grilla).
2. **`additionalProperties: false` por helper.** Los schemas nuevos usan `strictObject(...)` (una sola función que pone `additionalProperties: false` y `required` en cada nivel). El criterio de aceptación "el conteo literal aumentó en 6" no se cumple textualmente, pero cada objeto de la respuesta es estricto (13 ocurrencias de los campos del contrato en el archivo).
3. **Cancelado y hora de inicio.** El plan dice 404 solo "sin inscripción viva"; los must_haves dicen "hasta su hora de inicio". Se aplicó lo segundo en `/:id` y `/:id/attendees` (cancelado + empezado = 404) y en `/next`.

Nada más: el plan se ejecutó como estaba escrito.

## Decisions Made

- `place.previousName` solo se devuelve cuando `change` no es null (quien está anotado, antes del inicio y con `lugar` entre los campos cambiados); a un no anotado no se le revela.
- Reservable: `waitlistCount` de la página = 0 como pide el plan; `viewer.state` 'espera' sale de su reserva en `lista_espera` con su `waitlist_position`. `otherDates.viewerState` en reservable mapea `reservado` a 'asiste'.
- Reservable sin horario (DP-6): `goingCount` 0, `capacity` null, `listAvailable` false.
- Cuenta de "van" = todos los anotados de cuentas vivas, ocultos incluidos; la espera no suma.

## Issues Encountered

Ninguno. `test/setup.ts` arrancó a la primera.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del threat model del plan (T-219-24 a T-219-27 mitigados: visibilidad por anotado y por quien mira, 404 uniforme, schema estricto, topes de `attendees`).

## Self-Check: PASSED

Archivos creados y commits `0793ddcba`, `06c2b5010`, `11bc5adee` verificados en el historial.
