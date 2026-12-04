---
phase: 222-accionables-para-el-profe
plan: 04
subsystem: api
tags: [accionables, facts, build, tenancy, wellhub, integracion]
requires: ["222-01", "222-02"]
provides:
  - "facts.ts: loadAccionableFacts, loadPreviousAttendanceDates, loadScheduleToday, AccionableRosterEntry"
  - "build.ts: buildAccionables (textos del gimnasio + datos en lote + classifyAccionables)"
affects: [222-05]
tech-stack:
  added: []
  patterns: ["cargas en lote con inArray y número fijo de consultas por clase", "la regla de DP-5 vive solo en rules.ts (firstStartDateOf)"]
key-files:
  created:
    - el-templo-api/src/modules/accionables/facts.ts
    - el-templo-api/src/modules/accionables/build.ts
    - el-templo-api/test/accionables/accionables-build.test.ts
  modified: []
key-decisions:
  - "Se usan min()/max() de drizzle-orm en vez de sql crudo para las fechas agrupadas: el lint de tenancy queda en 0 sin exenciones"
  - "Las fechas que vuelven de MySQL pasan por asDateStr (string o Date) antes de compararse"
metrics:
  duration: "~40 min"
  completed: 2026-12-03
requirements-completed: [ACC-01, ACC-03, ACC-04]
---

# Phase 222 Plan 04: Datos de cada alumno y buildAccionables Summary

`buildAccionables` arma la vista de accionables de una clase con datos reales de MySQL: primera paga, primera visita Wellhub, pruebas anteriores, clases desde el inicio, asistencia anterior y registro del día (solo con permiso), todo en lote y filtrado por gimnasio.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `a5b36a2d5` | feat(222-04): cargas en lote de los datos de cada alumno y buildAccionables |
| 2 | `b27c201d6` | test(222-04): datos de los accionables contra MySQL real |

## Consultas de `loadAccionableFacts` (número fijo, sin N+1)

1. Asistencia anterior en lote (`MAX(session_date) < día de la clase`), se saltea si el caller pasa `previousAttendance`.
2. Primera paga: `MIN(start_date)` de `subscriptions` con join a `subscription_plans` (`paga`, `price_paid > 0`, `price_type_applied <> 'zero'`, plan no de prueba).
3. Primera asistencia Wellhub (`wellhub` y `wellhub_manual`) hasta el día de la clase.
4. Reservas de prueba no canceladas hasta el día de la clase.
5. Registro del día de la ventana de 7 días, solo si `includeCheckIns` (D-04).
6. Asistencias desde el inicio de los candidatos a "Nuevo", solo si hay alguno.

Son 5 consultas (4 si el caller trae la asistencia anterior, 6 con candidatos a "Nuevo"), sin importar cuántos alumnos tenga la clase. `loadScheduleToday` suma una consulta propia que la ruta llama aparte. Ningún `await` de consulta dentro de un bucle.

## Verificación

- Typecheck de la API: 0 errores. `lint:tenant`: `unlistedViolations: 0`, `DISCREPANCIAS: 0`, sin tocar la allowlist.
- Greps: `tenantWhere(` en `facts.ts` = 9 (≥ 8); `membershipKindOverride` = 0; `WELLHUB_ATTENDANCE_SOURCES` = 2; `firstStartDateOf(` = 1; sin `console.*` ni `any`.
- `test/accionables/accionables-build.test.ts`: **22/22 verdes** contra MySQL real local (~47 s). Corrida final después de arreglar los tipos del test: 22/22.
- Tipos de los tests (`tsconfig.test-check.json`): el comando terminó (639 líneas de base) y ninguna línea es de `accionables-build.test.ts`.
- Prettier sobre los tres archivos. Solo cambiaron los 3 archivos del plan.

## Mutaciones (copia en el scratchpad, restauración con `cp`, nunca `git checkout`)

| # | Mutación | Resultado |
|---|---|---|
| 1+2+4 (corrida A, juntas) | sacar `eq(subscriptionPlans.isTrial, false)`; sacar el descuento de la prueba en `classesSinceStart`; `firstStartDateOf(...)` → `primeraPaga ?? primeraWellhub` | ROJO exacto: caen D, H y G (3 tests, los tres esperados) |
| 3 (corrida B, SOLA) | sacar `tenantWhere(schema.subscriptions, ctx)` | ROJO: cae solo el test de aislamiento |
| 5 | sacar `ne(priceTypeApplied, "zero")` y `ne(bookings.status, "cancelado")` | ROJO: caen C3 e I (uno por cada una) |
| 6 (SOLA) | sacar `tenantWhere(schema.checkInResponses, ctx)` | ROJO: cae el aislamiento |
| 7 (SOLA) | sacar `tenantWhere(schema.attendance, ctx)` de la consulta Wellhub | ROJO: cae el aislamiento |

Todas restauradas y verificadas con `diff` contra la copia.

## Deviations from Plan

**1. [Rule 1 - test] El aislamiento usa un plan de El Templo para la suscripción del gimnasio 2**
- El plan decía "suscripción paga del gimnasio 2". Con el plan del gimnasio 2, el `join` a `subscription_plans` (que también lleva `tenantWhere`) ya la deja afuera y la mutación 3 no mordía. Se sembró la suscripción con `tenant_id` = gimnasio 2 pero apuntando a un plan de El Templo, para que el único filtro que la frena sea el de `subscriptions`. Se agregó la misma prueba para `attendance` (Wellhub) y `check_in_responses`, con sus mutaciones 6 y 7.

**2. [Rule 1 - test] Campos que no existen en el schema**
- El primer borrador del test insertaba `branchId` en `activities` y en `bookings`, que no tienen esa columna (el typecheck de tests lo marcó). Se sacaron; en runtime se ignoraban.

**3. Casos extra al plan (no son desvíos de contrato)**
- C3 (`price_type_applied = zero` con monto > 0), bordes del día 30 y 31 de "Nuevo", "1.ª clase" sin asistencias, K2 (registro de hace 8 días fuera de la ventana), K3 (energía de hoy entra; en la vista futura no se lee, DP-3), roster vacío, orden del roster y `loadScheduleToday` con horario inexistente.

**4. Planes de prueba por insert directo**
- Los planes (común y `is_trial`) se insertan directo en `subscription_plans`, sin `createTestPlan`, porque el alta por API no necesita token admin acá y así se controla `isTrial` sin depender del payload.

## Decisiones de diseño menores (opción conservadora)

- `classDate` del test es "hoy en la sede" (`todayInTz`) y las demás fechas son relativas a él: no depende del calendario ni mezcla UTC con el día de la sede.
- `priorTrialCount` y el descuento de pruebas salen de una sola consulta de reservas `<= classDate`; se cuentan como "anteriores" las de fecha estrictamente menor.
- Una asistencia sin horario (`schedule_id` NULL) nunca se descuenta como sesión de prueba (no hay cómo cruzarla).

## Dudas para Franco

Ninguna nueva.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-222-12 mitigado (`tenantWhere` literal en las 9 consultas y en los `ON`, `lint:tenant` 0, aislamiento probado con tres mutaciones de `tenantWhere` vistas en rojo), T-222-13 mitigado (sin permiso no se consulta `check_in_responses`, test K) y T-222-14 mitigado (5 a 6 consultas en lote).

## Self-Check: PASSED

- Archivos: `facts.ts`, `build.ts` y `accionables-build.test.ts` existen.
- Commits `a5b36a2d5` y `b27c201d6` presentes en `feat/222-accionables`.
