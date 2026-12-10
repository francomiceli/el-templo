---
phase: 225-el-resumen-del-a-o
plan: 01
subsystem: api
tags: [share, year-summary, pure-rules, tdd]
requires: []
provides:
  - buildYearSummary, YEAR_SUMMARY_RULES, AURA_ACTIVITY_TYPES, yearRef, YEAR_ENTRY_REF
  - tipos YearSummaryInput, YearSummaryFacts, YearCard
  - helpers puros isoWeekKey, weeksAndRecord, clearFavoriteWeekday, preferredHour, earlyLateOf, tenureOf
affects: [225-02, 225-03, 225-04, 225-06]
key-files:
  created:
    - el-templo-api/src/modules/share/year-summary-rules.ts
    - el-templo-api/test/unit/share-year-summary-rules.test.ts
decisions:
  - "D-28 aplicada: tarjeta 2 existe con hora o franja, suma atHeroCount, earlyLate en null si la hora grande ya es extrema"
metrics:
  tasks: 2
  files: 2
  tests: 55
---

# Phase 225 Plan 01: Reglas puras del resumen del año Summary

`buildYearSummary` decide, sin base de datos, la entrada (presentación o bienvenida) y las tarjetas 1 a 5 de «Mi 2026 en El Templo» con sus hechos numéricos; todos los umbrales están en `YEAR_SUMMARY_RULES`.

## Qué se hizo

- RED: 54 casos unitarios (commit `4b42368ed`), fallaban por import faltante.
- GREEN: `year-summary-rules.ts`, archivo puro (0 imports de base, Drizzle o `service`) (commit `0fdbe09c3`). Se sumó un caso (franja al 55%) para fijar el corte de 60%, total 55.
- Fechas siempre como texto `YYYY-MM-DD` con `Date.UTC`; semanas lunes a domingo (la que cruza el 31/12 es una sola); día de la semana 0 = lunes.
- Helpers exportados: `isoWeekKey`, `weeksAndRecord` (devuelve `{ weeks, record }`), `clearFavoriteWeekday`, `preferredHour` (devuelve `{ hour, band, atHeroCount } | null`), `earlyLateOf`, `tenureOf` (devuelve `{ months, weeks } | null`).

## Verificación

| Chequeo | Resultado |
|---|---|
| `vitest run -c vitest.config.unit.ts test/unit/share-year-summary-rules.test.ts` | 55 de 55 en verde |
| `check.sh api` | `api total 5 nuevos 0` |
| `prettier --check` de los dos archivos | limpio |
| Pureza (`grep -c "from \"../../db\|drizzle\|service"`) | 0 |
| `console.*` / `any` | ninguno |
| `lint:tenant` | no aplica (sin rutas, jobs ni tablas) |
| Mutation testing manual (14 mutaciones de umbrales y ramas) | 13 detectadas de entrada; la de `bandMinShare 0.6 a 0.5` sobrevivía y se agregó el caso del 55% (ahora detectada) |

Regla de meses copiada de `el-templo-app/src/utils/tenure.ts`: meses de calendario `(añoHoy - añoIngreso) * 12 + (mesHoy - mesIngreso)`, menos 1 si el día de hoy es menor que el de ingreso, piso en 0. No difiere de la de la app; solo opera sobre texto `YYYY-MM-DD` en vez de `Date`.

## Supuestos

1. **Empate arriba en la hora**: si dos horas empatan en el primer lugar (ej. 5 sesiones a las 19 y 5 a las 20) no hay «la» hora y se cae a la franja. El plan no lo definía.
2. **Mínimo de la franja**: se agregó `bandMinCount: 5` a `YEAR_SUMMARY_RULES` (el plan solo pedía 60% de peso). Sin él, un alumno con 10+ sesiones pero 1 sola asistencia con hora tendría «1 sesiones a la noche». Es una clave más en la constante, fácil de bajar o quitar. Efecto sobre la medición de la D-28: despreciable (afecta solo a quien tiene menos de 5 sesiones con hora).
3. `earlyLate` con hero hora extrema (< 08:00 o >= 20:00) va en null siempre, según la D-28 (aunque el otro extremo también cumpliera).
4. Semanas de la bienvenida: `floor(días desde el ingreso / 7)`, incluida la de 0 (la app no la muestra).
5. Sedes: se cuentan por pares únicos (fecha, sede), no por fila, para que dos filas del mismo día no inflen el orden.
6. Antigüedad en la tarjeta 5 y en la 3 solo con `months >= 2`; `facts.tenure` (para la bienvenida) conserva también 0 y 1 mes.

## Desvíos del plan

- Task 1: el plan pide >= 25 casos; son 54 en el commit rojo (55 al final). Un caso agregado en el commit verde (ver arriba).
- Se exporta además `earlyLateOf` (no figuraba en la lista de helpers): hace testeable el madrugador/nocturno cuando hay dos extremos, caso que no puede tener tarjeta 2 por sí solo.
- Clave nueva `bandMinCount` (supuesto 2).

## Known Stubs

Ninguno.

## Self-Check: PASSED

- `el-templo-api/src/modules/share/year-summary-rules.ts`: existe
- `el-templo-api/test/unit/share-year-summary-rules.test.ts`: existe
- commits `4b42368ed` (RED) y `0fdbe09c3` (GREEN) presentes; RED antes de GREEN
