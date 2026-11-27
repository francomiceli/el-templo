---
phase: 219-encuentros
plan: 02
subsystem: api
tags: [encuentros, reglas-puras, notificaciones, errores, tdd]
requires:
  - phase: 219-01
    provides: tablas encuentro_grupos, encuentros y encuentro_inscripciones (migración 0364)
provides:
  - reglas puras del módulo encuentros (fechas, horas, cupo, Aura, cambios, portadas, ventanas de avisos, fechas en español)
  - EncuentroError y sendEncuentroError con los 6 códigos del contrato
  - ENCUENTRO_NOTICE_COPY (7 funciones de texto de avisos)
  - routeOverride en QueueAdHocInput y en queueAdHocNotification
affects: [219-03, 219-04, 219-05, 219-06, 219-07, 219-08]
tech-stack:
  added: []
  patterns: [reglas puras sin reloj ni base, errores con código por AppError, textos de avisos como funciones puras]
key-files:
  created:
    - el-templo-api/src/modules/encuentros/rules.ts
    - el-templo-api/src/modules/encuentros/errors.ts
    - el-templo-api/test/unit/encuentros-rules.test.ts
    - el-templo-api/test/unit/encuentros-notice-copy.test.ts
  modified:
    - el-templo-api/src/modules/notifications/types.ts
    - el-templo-api/src/modules/notifications/service.ts
key-decisions:
  - "validateTimes rechaza llegada igual a la hora de inicio (la llegada tiene que ser estrictamente antes)"
  - "placeLabel devuelve '' si no hay ni nombre libre ni sede"
  - "slotsToPromote devuelve 0 con waiting <= 0 y nunca negativo"
requirements-completed: [EVT-01, EVT-02, EVT-05]
duration: 25min
completed: 2026-11-27
---

# Phase 219 Plan 02: Reglas, errores y textos de avisos de encuentros Summary

Reglas puras de encuentros (fechas 1 a 6, cupo y espera, Aura 0 a 5, ventanas de avisos a las 10:00 de la zona), errores con código, textos de los 7 avisos y `routeOverride` para que el aviso abra la página del encuentro sin romper la app vieja.

## Tareas

| Tarea | Commits |
|---|---|
| 1. Reglas puras (TDD) | `0f65745da` test (rojo), `318e7cc82` feat (verde) |
| 2. Errores y textos de avisos (TDD) | `229a6dc88` test (rojo), `39622f118` feat (verde) |
| 3. routeOverride en queueAdHocNotification | `c0d182d0f` feat |

## Verificación

- `encuentros-rules.test.ts`: 35 tests en verde. `encuentros-notice-copy.test.ts`: 13 en verde (corridos con `vitest.config.unit.ts`).
- `tsc --noEmit` de la API: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0.
- Sin tests de integración en este plan (el del `routeOverride` va en el plan 05, como indica el plan).
- `rules.ts` sin `Date.now()` ni imports de `db`.

## Deviations from Plan

None - plan ejecutado tal cual. Observación: el criterio "`grep -n 'routeOverride?: string' types.ts` devuelve una línea" da dos líneas, porque `QueueNotificationInput` ya tenía un `routeOverride?: string` propio (anterior a esta fase). El campo nuevo está solo en `QueueAdHocInput`.

## Decisiones del ejecutor

- `validateTimes("21:00","21:00")` da error (llegada estrictamente anterior): la opción más conservadora.
- `placeLabel` prioriza `placeName` y cae a `branchName`; sin ninguno devuelve cadena vacía.
- `isOwnCoverUrl` normaliza barras finales de la base antes de armar el prefijo.
- `ENCUENTRO_NOTICE_COPY.change` con una lista vacía o de 2+ campos usa el texto genérico "Cambiaron los datos"; con 1 campo usa el texto específico. El orquestador de avisos (plan 05/08) debe pasar `fields` ya ordenado con `mergeChangedFields`/`diffChangedFields`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. Mitigaciones T-219-05 (fechas/horas), T-219-06 (`routeOverride` solo desde servidor), T-219-07 (textos sin nombres ajenos) y T-219-08 (`isOwnCoverUrl`) implementadas y probadas donde aplica.

## Self-Check: PASSED

Archivos creados y commits `0f65745da`, `318e7cc82`, `229a6dc88`, `39622f118`, `c0d182d0f` verificados en el historial.
