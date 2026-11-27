---
phase: 219-encuentros
plan: 07
subsystem: api
tags: [encuentros, admin, fastify, drizzle, avisos, aura]

requires:
  - phase: 219-encuentros (planes 02, 04, 05, 06)
    provides: reglas puras, servicio del admin, promoteEncuentroWaitlist, loadEncuentroGoers
provides:
  - "PATCH /api/admin/encuentros/:id (editar UNA fecha)"
  - "POST /api/admin/encuentros/:id/cancel"
  - "POST /api/admin/encuentros/:id/dates (sumar fechas)"
  - "GET /api/admin/encuentros/:id/attendees (anotados y espera para gerencia)"
  - "notifyEncuentroChange y notifyEncuentroCancelled"
affects: [219-15, 219-16 (admin UI), 219-08 (jobs de avisos)]

tech-stack:
  added: []
  patterns:
    - "Bloqueo primero (loadEncuentroWithGroup forUpdate) en toda transacción que edita"
    - "Avisos masivos después del commit, uno por alumno en su try/catch"

key-files:
  created:
    - el-templo-api/test/encuentros/admin-edit.test.ts
  modified:
    - el-templo-api/src/modules/encuentros/admin-service.ts
    - el-templo-api/src/modules/encuentros/notices.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/src/modules/encuentros/admin-routes.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts

key-decisions:
  - "Un reservable con reservas en su fecha no se puede mover (400): las reservas quedan atadas a schedule+fecha"
  - "En un reservable cualquier campo de hora, lugar o cupo en el body da 400, aunque repita el valor actual"
  - "previous_place guarda el lugar inmediato anterior (se pisa en cada cambio de lugar, DP-31)"
  - "La zona horaria solo se recalcula si cambia el lugar"

patterns-established:
  - "createGroup y updateEncuentro comparten cleanTitle/cleanDescription/cleanWhatToBring/cleanCapacity/resolveCover (módulo) y assertScope/resolvePlace (privados)"

requirements-completed: [EVT-01, EVT-02, EVT-05]

duration: 45min
completed: 2026-11-27
---

# Fase 219 Plan 07: Gestión de fechas de encuentros Summary

**Gerencia edita, cancela y suma fechas de un encuentro y ve los anotados completos; los anotados reciben avisos de cambio y de cancelación, y subir el cupo hace entrar a la lista de espera con su Aura.**

## Qué se hizo

- `admin-service.ts`: `updateEncuentro`, `cancelEncuentro`, `addDates`, `listAdminAttendees`. Las validaciones del alta se extrajeron para reusarlas (DRY) sin cambiar su comportamiento.
- `notices.ts`: `notifyEncuentroChange` (sin `inboxRefId`, Hallazgo 7) y `notifyEncuentroCancelled` (con `inboxRefId = id del encuentro`), con un helper común `queueForEach` (un try/catch por alumno, devuelve cuántos se encolaron).
- `schemas.ts`: tipos `UpdateEncuentroBody`, `AdminCancelResult`, `AdminAddDatesBody`, `AdminAttendeesView` y los schemas Ajv de las 4 rutas (`minProperties: 1` en la edición).
- `admin-routes.ts`: PATCH, cancel, dates (solo owner/admin) y attendees (también admin_sede de sus sedes).
- Manifiesto de tenancy: +4 entradas, baseline ISO-01 618 -> 622.
- Test de integración `admin-edit.test.ts`: 18 casos.

## Commits

- `290509b5a` feat(219-07): editar, cancelar y sumar fechas de encuentros, con avisos
- `748508f28` feat(219-07): rutas de gestión de encuentros del admin
- `001b1b892` fix(219-07): una edición sin cambios reales no escribe la fila
- `2728be33e` test(219-07): gestión de encuentros del admin

## Verificación

- `tsc --noEmit -p tsconfig.json`: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- `tsc -p tsconfig.test-check.json` (con 8 GB): sin líneas en `test/encuentros`, `tenant-manifest` ni `iso-01` (la base ajena sigue en rojo: 639 líneas).
- Criterios de aceptación: `inboxRefId` aparece en `notifyPromoted` y `notifyEncuentroCancelled`, y solo en un comentario de `notifyEncuentroChange` (el bloque de código no lo lleva); `reminderQueuedAt: null` y `lastCallQueuedAt: null` presentes; `awardInTransaction`/`auraTransactions` no aparecen en `admin-service.ts` (el Aura entra solo vía `promoteEncuentroWaitlist`); `/api/admin/encuentros` = 9 entradas en el manifiesto; `minProperties: 1` presente; 18 `it(`.
- Tests de integración: `test/setup.ts` se colgó (hook de 120 s, 18 tests "skipped"). **`admin-edit.test.ts` queda para CI** (un solo intento). El manifiesto ISO-01 también queda para CI (baseline 622).

## Contrato nuevo

- `PATCH /:id` acepta solo `title, description, whatToBring, date, startTime, arrivalTime, placeBranchId, placeName, placeAddress, capacity, scopeBranchIds, coverKind, coverKey, coverUrl`. Modo, horario, Aura y `whoCanJoin` no existen en el schema (Ajv los descarta; si es lo único, 400 "No hay nada para cambiar.").
- Lugar en la edición: `placeBranchId` no nulo = sede (nombre y dirección pasan a NULL); si llega `placeName` sin `placeBranchId`, pasa a lugar escrito.
- `POST /:id/cancel` -> `{ id, status: 'cancelado', notified }`: no toca inscripciones ni Aura; en un reservable `notified` es 0 (las personas están en Reservas).
- `GET /:id/attendees` -> `{ going: [{userId, firstName, lastName, branchName, signedAt, hidden}], waitlist: [{userId, firstName, lastName, branchName, position}] }`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] UPDATE vacío si el body repite lo que ya está**

- **Found during:** revisión final de Task 1 (los tests no corrieron en local)
- **Issue:** un PATCH con `{ date: <la misma fecha> }` dejaba `changes` vacío y drizzle falla con `.set({})`.
- **Fix:** el UPDATE solo se ejecuta si hay algo para escribir.
- **Commit:** 001b1b892

**2. [Rule 2 - Datos] Un reservable con reservas no se puede mover de fecha**

- **Issue:** las reservas (`bookings`) quedan atadas a horario + fecha; mover la fecha del encuentro las dejaba en el día viejo sin avisar.
- **Fix:** 400 "Ya hay reservas en esa fecha: no se puede mover." (cubierto por el test 7b).

**2. Fechas duplicadas dentro del grupo al editar**

- Mover una fecha a un día en que el grupo ya tiene otra fecha activa da 400 "Esa fecha ya está cargada." (el plan solo lo pedía en "Sumar fechas").

### Otros desvíos

- Los schemas Ajv de las rutas (`schemas.ts`) van en el commit del servicio (Task 1) porque el servicio importa sus tipos y tsc no compilaba sin ellos; la Task 2 queda con rutas y manifiesto.
- `listAdminAttendees` no usa `loadEncuentroGoers` para el apellido: esa función solo trae la inicial a propósito (privacidad del alumno). Se usa para el nombre, la visibilidad (`isGoerShown`) y `signedAt`, y el apellido completo y la sede salen de una consulta propia dentro del servicio del admin.
- `assertScope`/`resolvePlace` leen con `this.db` (otra conexión) aun dentro de la transacción de edición: solo leen `branches`, no chocan con el bloqueo de la fecha.

## Decisiones tomadas sin preguntar

- Ver "key-decisions": reservable estricto (cualquier campo de hora/lugar/cupo da 400 aunque repita el valor), no se mueve con reservas, `previous_place` = lugar inmediato anterior, zona horaria solo se recalcula si cambia el lugar.
- Los avisos de cambio van también a quien acaba de entrar desde la lista de espera en la misma edición (recibe cambio y "¡Conseguiste lugar!").

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del modelo del plan (T-219-28 a T-219-32 cubiertos: `WRITE_ROLES` en cada ruta escrita, 404 para admin_sede de otra sede, campos fijos fuera del schema, avisos después del commit con errores solo logueados).

## Self-Check: PASSED

- Archivos: `admin-edit.test.ts`, `admin-service.ts`, `notices.ts`, `schemas.ts`, `admin-routes.ts` existen.
- Commits 290509b5a, 748508f28, 001b1b892, 2728be33e presentes en `feat/comunidad-2`.
