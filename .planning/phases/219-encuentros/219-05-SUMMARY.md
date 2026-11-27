---
phase: 219-encuentros
plan: 05
subsystem: api
tags: [encuentros, inscripcion, lista-de-espera, aura, fastify, drizzle]

requires:
  - phase: 219-encuentros
    provides: schema 0364, reglas puras, errores con código, Aura "encuentro" (0365), lecturas y fixtures del plan 04
provides:
  - EncuentrosSignupService (attend y leave) con cupo, espera y Aura en la misma transacción
  - promoteEncuentroWaitlist exportada (la usa el plan 07)
  - notifyPromoted, ENCUENTRO_DESTINATION y encuentroRoute (avisos de encuentros del alumno)
  - POST y DELETE /api/members/encuentros/:id/attend con topes por IP y por alumno
affects: [219-06, 219-07, 219-08, 219-10, 219-11, 219-12]

tech-stack:
  added: []
  patterns:
    - "Bloqueo de la fecha (FOR UPDATE) como PRIMERA lectura de la transacción"
    - "Aviso después del commit, con el error solo logueado"

key-files:
  created:
    - el-templo-api/src/modules/encuentros/signup-service.ts
    - el-templo-api/src/modules/encuentros/notices.ts
    - el-templo-api/src/modules/encuentros/member-routes.ts
    - el-templo-api/test/encuentros/signup.test.ts
  modified:
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/src/app.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts

key-decisions:
  - "El bloqueo de la fecha va antes de cualquier lectura común (foto REPEATABLE READ)"
  - "Una sola función awardAsisto sirve al alta y a la promoción; la baja usa reverseAsisto"
  - "Dar de baja sin inscripción viva en una fecha cancelada responde 200 con ceros (idempotente); con inscripción viva y cancelada, 409"
  - "auraRemoved es el valor positivo de lo restado"

patterns-established:
  - "renumberWaitlist deja la espera en 1..n tras cada baja o promoción"
  - "Un reservable o una sede no convocada responden distinto: 404 si no está convocada (antes que 409 reservable)"

requirements-completed: [EVT-02, EVT-05]

duration: sesión única
completed: 2026-11-27
---

# Phase 219 Plan 05: Inscripción a encuentros Summary

**El alumno toca "Asisto", queda en espera por elección y se da de baja; el Aura se acredita y se revierte en la misma transacción, y quien sale de la espera recibe el aviso "¡Conseguiste lugar!".**

## Performance

- **Tasks:** 3/3
- **Files:** 4 creados, 5 modificados

## Accomplishments

- `EncuentrosSignupService.attend` / `leave`: orden de rechazos del contrato (404, 409 reservable, 409 cancelado, 409 empezado, 403 no habilitado, 409 lleno), idempotencia (D-14) y carrera cubierta por el UNIQUE de inscripción viva.
- Aura (D-16, D-17, DP-10, DP-11): alta con `aura_amount`, baja con `-(monto de ESA inscripción)`, nada si Aura 0, módulo apagado o sin fila de alta. `Asisto, baja, Asisto` deja +n con 3 filas.
- `promoteEncuentroWaitlist` (exportada): promueve en orden de puesto, con CAS, Aura y renumeración; aviso fuera de la transacción.
- Rutas con `request.user.userId` siempre, topes 30/min por IP y 20/min por alumno (DP-42), manifiesto ISO-01 613 a 615.

## Task Commits

1. **Task 1: servicio de inscripción y aviso** - `c2bf8fc83` (feat; incluye los tipos y schemas `AttendResult`/`LeaveResult` que el servicio necesita)
2. **Task 2: rutas, topes y manifiesto** - `411bdff0b` (feat)
3. **Corrección de carrera (hallada por el test 7)** - `e6f10c98c` (fix)
4. **Task 3: test de integración** - `2f6f98446` (test)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Sobrecupo con dos "Asisto" simultáneos**
- **Found during:** Task 3 (caso 7, DP-20)
- **Issue:** `loadViewer` corría ANTES del `SELECT ... FOR UPDATE`. La primera lectura común de la transacción fija la foto REPEATABLE READ, así que el conteo posterior no veía la inscripción que el otro pedido acababa de confirmar: los dos quedaban `asiste` con cupo 1.
- **Fix:** el bloqueo de la fecha pasa a ser la primera lectura en `attend` y en `leave`.
- **Files modified:** `el-templo-api/src/modules/encuentros/signup-service.ts`
- **Commit:** `e6f10c98c`

**2. [Estructura] `schemas.ts` en el commit de la tarea 1**
- Los tipos `AttendResult` y `LeaveResult` (y los schemas de ruta) se escribieron junto con el servicio porque este los importa; el plan los ubicaba en la tarea 2.

**3. [Criterio de aceptación] `awardInTransaction` aparece 2 veces, no 3**
- El alta y la promoción comparten la función `awardAsisto` (DRY) y la baja usa `reverseAsisto`. Las tres rutas de Aura existen y están probadas.

**4. [Regla de la fase] Segunda corrida de `signup.test.ts`**
- El test corrió dos veces: la primera falló el caso 7 (bug real de arriba) y la segunda, tras el arreglo, dio 15/15. `test/setup.ts` arrancó bien en las dos (~120 s).

## Verificación

- `tsc --noEmit` API: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- `tsc -p tsconfig.test-check.json` (con 8 GB): ningún error en `test/encuentros`, `src/modules/encuentros`, `tenant-manifest` ni `iso-01`.
- `test/encuentros/signup.test.ts`: 15/15 en verde.
- `test/tenancy/iso-01-manifiesto.test.ts` (613 a 615): no corrido localmente, queda para CI.

## Decisions Made

- El 404 por sede no convocada va antes del 409 por reservable/cancelado/empezado; una inscripción viva ya existente se devuelve antes de cualquier regla (idempotencia).
- `DELETE` sin inscripción viva sobre una fecha convocada (aunque esté cancelada o empezada) devuelve 200 con `auraRemoved: 0`.
- El body de `POST` es opcional en el handler (`request.body?.waitlist`), pero el schema exige un objeto: la app debe mandar al menos `{}`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. Todas las mitigaciones T-219-18 a T-219-23 están implementadas (userId de `request.user`, neto máximo +n, bloqueo de fecha con test de carrera, 404 indistinguible, aviso fuera de la transacción, `canJoin`).

## Self-Check: PASSED

Archivos y commits `c2bf8fc83`, `411bdff0b`, `e6f10c98c` y `2f6f98446` verificados en `git log`.
