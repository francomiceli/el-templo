---
phase: 225-el-resumen-del-a-o
plan: 16
subsystem: api-tests
tags: [share, year-summary, integration-tests, percent, exercises, aura]
requires: [225-13, 225-14, 225-15]
provides:
  - test/share/_helpers.ts: seedTrainingPopulation, seedAttendanceDays, seedPlanAttendance, seedPlanSession, planActivitySchedule, setDayModes, clearDayModes, trainingDates
  - test/share/year.test.ts: casos 14 a 22
  - test/share/year-events.test.ts: casos 3, 5, 6 actualizados y 12, 12b, 13, 14 nuevos
affects: [225-19]
key-files:
  modified:
    - el-templo-api/test/share/_helpers.ts
    - el-templo-api/test/share/year.test.ts
    - el-templo-api/test/share/year-events.test.ts
metrics:
  tasks: 2
  files: 3
---

# Phase 225 Plan 16: Tests de integración de la API (seis tarjetas) Summary

Tests de integración contra MySQL real, escritos y NO corridos (CI), para el porcentaje, los ejercicios y el Aura de las seis tarjetas. Sin tocar `src/`.

## Qué se hizo

- `_helpers.ts`: `seedTrainingPopulation` (personas livianas con N días de asistencia, en cualquier gimnasio vía `ctx`), `seedAttendanceDays`, `seedPlanAttendance` (asistencia + fila `presencial-<fecha>` con el nivel), `seedPlanSession` (sesión aprobada con bloques, ejercicios y prescripciones; `role`, `formatName` y `exerciseType` por bloque/fila), `planActivitySchedule` (reutiliza la actividad por nombre), `setDayModes` / `clearDayModes` (con `tenantWhere`), `trainingDates`, tipo `SessionLevel` derivado del schema.
- `year.test.ts`: `beforeEach` con `resetTrainingDistributionCache()`, `afterAll` con `clearDayModes`; (11) pasa a la tarjeta 5; (13) revisa que ninguna tarjeta traiga `tenure`/`startedMonth`/`branches`. Casos nuevos (14) a (22) (el 19 a 22 en un `describe` propio con `clearDayModes` en su `beforeEach`; el sábado ROM del (20) usa `setDayModes` dentro del caso).
- `year-events.test.ts`: `beforeEach` con caché reseteada y `clearDayModes`, `afterAll` con `clearDayModes`; (3) comparte 1, 2, 5 y 6 (ocho de Aura); (5) cubre 20262..20266; (6) usa 20267. Nuevos: (12) 20263 acredita 2 y luego 0, (12b) población chica da 400, (13) solo Aura comparte 20265, (14) las seis suman 12 y 20267 da 400.

## Commits

- `5d5b7c95b` test(225-16): ruta del resumen con porcentaje y ejercicios
- `d0bd557f5` test(225-16): Aura de las seis tarjetas

## Verificación

- Tests de integración: NO corridos (necesitan MySQL; CI). Cantidad escrita: year.test.ts 9 casos nuevos (14..22), year-events.test.ts 4 nuevos (12, 12b, 13, 14) y 3 modificados (3, 5, 6).
- Typecheck acotado (tsconfig temporal con `src/**`, `test/helpers.ts`, `test/fixtures/**`, `test/share/_helpers.ts`, `year.test.ts`, `year-events.test.ts`; `tsc --noEmit -p`, borrado después): solo los errores ajenos conocidos (`src/app.ts` 3, `photo-reencode.ts` 1, `per-user-rate-limit.ts` 1, `test/helpers.ts` 2). 0 errores en los tres archivos del plan.
- `prettier --check` limpio en los tres archivos.
- `check.sh api`: `api total 5 nuevos 0`. `pnpm lint:tenant`: código 0, `DISCREPANCIAS: 0`.
- `grep -c "resetTrainingDistributionCache()"`: 1 en cada archivo (en su `beforeEach`). `grep -c 20267 year-events.test.ts`: 4. Sin `any`, sin `console.*`, sin ids de `users` fijos. No quedó ningún `tsconfig` temporal en el árbol.

## Relectura (lista del plan)

- `tenantValues` en cada insert (30 operaciones de escritura/lectura revisadas a mano) y `tenantWhere` en cada select/update/delete de los tres archivos: OK.
- Ningún id fijo: los alumnos salen de `createTestMember` (`adult()`), las personas de población de `seedTrainingPopulation` y las sedes de consultas.
- Caché reseteada en cada `beforeEach` de los dos archivos.
- Fechas de plani derivadas con `weekDayToDate` (semanas 40 y 41); el 2026-02-17 literal es a propósito (martes de la «semana 0»).
- Ningún caso depende del orden de otro: `cleanAllTestData` limpia usuarios, asistencias, sesiones, bloques, prescripciones, ejercicios, actividades y horarios; `day_modes` lo borra `clearDayModes` en el `beforeEach` de los casos de ejercicios, en el `beforeEach` de `year-events` y en `afterAll` de los dos archivos.
- Cada protagonista tiene >= 10 fechas en `completed_sessions` (`datesOf(10|12)`) y sus días de `attendance`.

## Desvíos

**1. [Rule 1 - test que no discriminaba] Caso (22): números del plan cambiados**
- **Issue:** con los valores del plan (combos 30/ALT 30, Deuteros 40/20; plancha 180/180, 300/120) el resultado correcto (dominadas 50, plancha 5 min) es el mismo escalón que el de cada error posible: sumar el ALT da 80 → 50, tomar el Deuteros mayor da 70 → 50, plancha 480 s → 5. El test habría pasado con el bug.
- **Fix:** martes `COMBOS_II` 50 dominadas y 300 s, ALT igual; jueves `DEUTEROS_1` 100 y 600 s, `DEUTEROS_2` 50 y 300 s. Correcto: dominadas 100 y plancha 10 min; con el ALT 150 y 15; con el Deuteros mayor 150 y 15; sumando los dos Deuteros 200 y 20. Cada error cae en un escalón distinto.
- **Files:** `year.test.ts`.

## Supuestos

- El gimnasio 1 de la base de test tiene al menos dos sedes activas y físicas (los casos 14 y 17 lo exigen con un `expect` de mensaje claro, como ya hace el `beforeEach` con la primera).
- Las claves null de la tarjeta 5 (`activities`, `checkIns`, `auraGiven`, `auraReceived`) se comparan con `?? null`, porque no pude asegurar si el serializador del esquema las emite como `null` o las omite. Vale para las dos formas.
- No aseguré el nombre exacto de la tarjeta 3 más allá de `COALESCE(public_name, name)` calculado con `publicName ?? name` en JS (igual semántica salvo que `public_name` sea cadena vacía, que se tomaría como nombre).
- La Aura «ganada pero no actividad» se siembra con `streak_bonus` (está en el enum real, fuera de `AURA_ACTIVITY_TYPES` y dentro de `earnedRowsFilter`).
- Compartir suma Aura `social` al libro, que cuenta como «ganada» en el año: no afecta a ningún caso porque en los que importa la tarjeta 5 ya existe por una siembra propia. Si algún día la validación de la tarjeta 5/6 se evaluara después de compartir otra tarjeta sin Aura sembrada, el resultado cambiaría.
- Los `dayId` de plani usan el id de nivel real (`alfa`, `delta`) sin acentos; el `levelGroup` de `seedApprovedSession` mapea `alfa`/`delta` a `alfa_delta`.

## Lo que no pude asegurar sin correrlo

- Que `seedTrainingPopulation` inserte en un solo `INSERT` multi-fila y que `$returningId()` devuelva un id por fila en el mismo orden (lo uso para asignar días a cada persona): es el comportamiento documentado de Drizzle/MySQL, pero no lo comprobé en la base.
- Que `users` no tenga otra columna obligatoria sin default (copié los campos de `crearSocioDeOtroGimnasio` en `test/helpers.ts`).
- Que `exercises` no tenga un índice único que choque (nombre único por contador: `<nombre> #<n>`) ni otra columna obligatoria (`pattern`, `category`, `exercise`, `effort`, `route` están, el resto tiene default).
- Los `ref` de las seis tarjetas (`yearRef(n)`) y la forma `lines` (`family`, `unit`, `atLeast`) están tomados del código y del SUMMARY 15, pero la serialización real del esquema la confirma CI.
- Que la tarjeta 2 siga existiendo en (14) y en `withSixCards` con las asistencias a las 18:00 (la 6 depende de la hora); está calculado contra `preferredHour` pero no corrido.

## Hallazgos para el orquestador

- Ninguno sobre `src/`. Sin bugs detectados por relectura.
- En (3) de `year-events.test.ts` ahora se comparte la tarjeta 5, así que el test depende de que `streak_bonus` cuente como Aura ganada (`earnedRowsFilter` solo excluye `subscription_discount` y el ajuste manual de suscripción).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: solo tests. Mitigaciones T-225-40 (caso 18), T-225-50 (`clearDayModes`) y T-225-41 (casos 5, 6, 12 a 14 de `year-events`) escritas; T-225-42 aceptado (CI).

## Self-Check: PASSED

Archivos y commits verificados con `git log` y `git status` (solo queda `.planning/STATE.md` ajeno modificado).
