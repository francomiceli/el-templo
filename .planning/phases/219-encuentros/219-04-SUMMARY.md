---
phase: 219-encuentros
plan: 04
subsystem: api
tags: [encuentros, admin, fastify, drizzle, tenancy, reservas]
requires:
  - phase: 219-encuentros (planes 01 a 03)
    provides: tablas strict de encuentros, reglas puras (rules.ts), errores, fuente de Aura
provides:
  - API del admin para crear encuentros (1 a 6 fechas, "Asisto" o reservable) y leerlos para el calendario
  - queries.ts con las lecturas compartidas (también las usará el alumno)
  - fixtures de test reutilizables (test/encuentros/_fixtures.ts)
affects: [219-05, 219-06, 219-07, 219-08]
tech-stack:
  added: []
  patterns:
    - "Servicio de clase con constructor (fastify) y resúmenes armados en lote (sin N+1)"
    - "Schemas de respuesta con todos los campos declarados (Ajv removeAdditional)"
key-files:
  created:
    - el-templo-api/src/modules/encuentros/queries.ts
    - el-templo-api/src/modules/encuentros/admin-service.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/src/modules/encuentros/admin-routes.ts
    - el-templo-api/test/encuentros/_fixtures.ts
    - el-templo-api/test/encuentros/admin-create.test.ts
  modified:
    - el-templo-api/src/app.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
key-decisions:
  - "schemas.ts (tipos y schemas) se commiteó con la Tarea 1 porque el servicio importa los tipos"
  - "En reservable las sedes convocadas son las del body; solo lugar, hora, cupo y Aura se fuerzan desde el horario"
  - "Con sede como lugar, placeName y placeAddress se guardan NULL (la dirección sale de la sede)"
requirements-completed: [EVT-01, EVT-04]
duration: 55min
completed: 2026-11-27
---

# Fase 219 Plan 04: Alta y lectura de encuentros del admin Summary

**API de gerencia para crear encuentros de 1 a 6 fechas (propio o reservable atado a un horario de Reservas) y calendario de lectura con alcance por sede, con 32 tests de integración verdes.**

## Qué se hizo

- `queries.ts`: `loadEncuentroWithGroup` (con `forUpdate`), `liveCountsByEncuentro`, `activeDatesByGroup`, `activeGroupSize`, `branchInfo`, `resolveEncuentroTimezone` (DP-4), `reservableSlotCounts` (DP-45: una consulta de reservas agrupada por horario y fecha, con `vigentSlotBookingCondition`, más una de cupos efectivos) y `slotKey`.
- `admin-service.ts` (`EncuentrosAdminService`): `createGroup` (validaciones D-03, D-05, D-11, D-16, D-28, DP-39, todo o nada en una transacción), `list`, `getDetail`, `buildDetail` (para las escrituras del plan 05) y `listReservableSchedules`. Un solo `buildSummaries` arma los conteos de todas las filas: lista y detalle comparten la misma ruta de cálculo.
- `schemas.ts`: tipos del contrato y schemas de ruta; `adminDetailResponseSchema` exportado para que el PATCH del plan 05 lo reuse. `scheduleDayOfWeek` declarado.
- `admin-routes.ts`: `GET /`, `GET /schedules`, `GET /:id`, `POST /`, `POST /cover-upload-url`; lectura owner, admin y admin_sede; escritura owner y admin; `createdBy` de `request.user.userId`.
- Registro en `app.ts`, 5 entradas `tenant-scoped` en el manifiesto y `ENTRADAS_BASELINE` 608 a 613.

## Tareas y commits

| Tarea | Commit | Descripción |
|---|---|---|
| 1 | `d6889602f` | feat(219-04): servicio de alta y lectura de encuentros del admin |
| 2 | `3b6cadbeb` | feat(219-04): rutas del admin de encuentros (alta y lectura) |
| 3 | `f56ddefed` | test(219-04): alta y lectura de encuentros del admin |

## Verificación

- `tsc --noEmit` (API): 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- `tsc -p tsconfig.test-check.json`: 0 errores en `test/encuentros`, `modules/encuentros`, manifiesto e ISO-01 (el resto es la deuda previa).
- `test/encuentros/admin-create.test.ts`: 32/32 verdes (175 s; `test/setup.ts` arrancó a la primera).
- `test/tenancy/iso-01-manifiesto.test.ts`: 13/13 verdes con el baseline en 613.
- Prettier sobre todos los archivos tocados.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `schemas.ts` adelantado a la Tarea 1**
- **Found during:** Tarea 1
- **Issue:** el servicio importa `CreateEncuentroBody`, `AdminEncuentroSummary` y `AdminEncuentroDetail`, que el plan ubica en `schemas.ts` (Tarea 2); sin el archivo el commit de la Tarea 1 no compila.
- **Fix:** `schemas.ts` completo entra en el commit de la Tarea 1; la Tarea 2 queda con rutas, registro y manifiesto.
- **Commit:** d6889602f

**2. [Rule 1 - Bug] `payload` de `post()` en el test**
- **Issue:** `CreateEncuentroBody` (interface) no es asignable a `Record<string, unknown>`; 30+ TS2345.
- **Fix:** el helper recibe `payload: object`.

Fuera de eso: el plan se ejecutó tal cual. Los criterios de aceptación se cumplen (`tenantWhere` 13 en queries, `tenantValues` 3 en el servicio, 13 `additionalProperties: false`, 5 entradas de manifiesto, 32 `it(`).

## Decisiones tomadas por mi cuenta

- Reservable: `scopeBranchIds` se respeta tal cual viene del body (no se fuerza a la sede del horario); se fuerzan hora, lugar (sede del horario), llegada NULL, cupo NULL y Aura 0.
- Con `placeBranchId` en modo "Asisto", `placeName` y `placeAddress` se descartan (D-03: sede O texto, nunca mezcla; `placeLabel` daría prioridad al texto y taparía el nombre de la sede).
- El Aura se valida 0..5 en el servicio también para reservable (antes de forzar a 0); el schema ya lo corta en la ruta.
- Fechas validadas además como calendario real (`isRealDate`): el patrón del schema deja pasar `2099-02-31`.
- Un horario borrado (`schedule_id` NULL en el grupo) deja a un reservable con conteos 0 y `capacity` null.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan (T-219-12 a T-219-17 mitigados: roles por ruta con test de 403, `assertTenant` + `tenantWhere`, `assertBranchesBelongToTenant` y horario cargado con `tenantWhere`, `createdBy` del token, `isOwnCoverUrl`, rango máximo de 62 días).

## Self-Check: PASSED

- Archivos creados verificados: queries.ts, admin-service.ts, schemas.ts, admin-routes.ts, _fixtures.ts, admin-create.test.ts.
- Commits d6889602f, 3b6cadbeb y f56ddefed presentes en `git log`.
