---
phase: 225-el-resumen-del-a-o
plan: 02
subsystem: api
tags: [share, year-summary, route, tenancy]
requires: [225-01]
provides:
  - loadYearSummary, branchToday, countYearSessions, wasYearEntryPresented
  - GET /api/members/share/year
  - RATE_LIMITS.shareYear, shareYearResponseSchema
affects: [225-03, 225-04, 225-06]
key-files:
  created:
    - el-templo-api/src/modules/share/year-summary.ts
    - el-templo-api/test/share/year.test.ts
  modified:
    - el-templo-api/src/modules/share/routes.ts
    - el-templo-api/src/modules/share/schemas.ts
    - el-templo-api/src/modules/share/service.ts
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
metrics:
  tasks: 3
  files: 8
---

# Phase 225 Plan 02: Datos del resumen del año y ruta GET /share/year Summary

`GET /api/members/share/year` devuelve `{ eligible: false }` o `{ eligible: true, ...hechos }`, con los hechos de `buildYearSummary` calculados al vuelo desde consultas por gimnasio; la ruta pasa los gates de tenancy sin tocar la allowlist.

## Qué se hizo

- `year-summary.ts` (sin importar `service.ts`): siete consultas, todas con `tenantWhere`, y las tres funciones auxiliares que usan los planes 03 y 04.
  - (a) `completed_sessions` del año con sede por calle (`COALESCE(public_name, name)`).
  - (b) `attendance` del año con `schedules.start_time`.
  - (c) Aura ganada con `earnedRowsFilter()` en `[2026-01-01, 2027-01-01)`.
  - (d) actividades con Aura (ver supuesto 1).
  - (e) `COUNT(DISTINCT date)` de `check_in_responses`.
  - (f) dos `SUM(amount)` de `aura_gifts` vigentes (como quien da y como quien recibe). Nunca se selecciona una columna de otra persona.
  - (g) `users.created_at` pasado a fecha local de la sede.
- Ruta `GET /year`: `resolveEligibleViewer` (ahora exportado de `service.ts`), `branchToday`, `loadYearSummary`; alumno y rol salen de `request.user`, sin parámetros; `config: { rateLimit: RATE_LIMITS.shareYear }` (60 por minuto por IP, igual que `shareContext`).
- Esquema de respuesta: un único objeto de tarjeta con todas las propiedades opcionales y `additionalProperties: false` (no `oneOf`). Declara `atHeroCount`, `earlyLate`, `tenure` (con o sin `months`, o null), `branches`, `band`, `hour`, `recordWeek`, `weekday` y los campos de las tarjetas 4 y 5. Todo campo nuevo de una tarjeta se tiene que declarar en `shareYearCardSchema` o se pierde en silencio. Los tests de integración (casos 12, 12b y 13) lo verifican contra Fastify real, pero no se corrieron (CI).
- Test de integración `test/share/year.test.ts`: 14 casos (`it(`), escritos y NO corridos.

## Verificación

| Chequeo | Resultado |
|---|---|
| `check.sh api` (tras tareas 1 y 2 y al final) | `api total 5 nuevos 0` |
| `pnpm lint:tenant` | `DISCREPANCIAS: 0`, exit 0; `tenant-lint-allowlist.json` sin cambios |
| `prettier --check` de todo lo tocado | limpio |
| `grep -c "tenantWhere\|tenantValues" year-summary.ts` | 17 (mínimo pedido: 8) |
| `grep -c 'service"' year-summary.ts` | 0 (no importa `service.ts`) |
| Unit `share-year-summary-rules` + `share-piece-kinds` | 62 de 62 en verde (55 + 7) |
| Typecheck acotado del test (tsconfig temporal con `src/**`, `test/share/year.test.ts` y sus helpers) | 0 errores en `test/share/year.test.ts`; solo los ajenos conocidos: `src/app.ts` (3), `photo-reencode.ts` (1), `per-user-rate-limit.ts` (1), `test/helpers.ts` (2) |
| Test de integración | NO corrido (necesita MySQL; queda para CI) |

## Conteos

| Conteo | Antes | Después |
|---|---|---|
| `ENTRADAS_BASELINE` | 656 | 657 |
| `GYM_OWNED_TABLES` / `schemaTables` | 148 / 153 | sin cambios |

Manifiesto: `"GET /api/members/share/year": { categoria: "tenant-scoped" }` junto a las otras de share, con la línea de historial en `iso-01-manifiesto.test.ts`.

## `AURA_ACTIVITY_TYPES`

No cambió. Los seis nombres (`encuentro`, `challenge`, `extra_block`, `stretch`, `goal_plan_completion`, `program_week_completion`) existen en el enum `source_type` de `aura_transactions` (`db/schema/aura-transactions.ts`); cinco de ellos están además en `OLIMPO_WEEK_SOURCES` y `challenge` es un `AuraSourceType` válido.

## Supuestos

1. **Conteo de actividades con Aura**: no es `COUNT(*)` de filas. Cada movimiento a favor suma 1 y cada reversa (`amount < 0`, p. ej. la baja de un encuentro, que resta con `encuentro_baja`) resta 1, con piso en 0. Así quien se anota y se da de baja no suma una actividad que ya no tiene. Para los demás tipos no hay reversas, así que equivale a contar filas.
2. **Regalos de Aura**: la ventana del año usa `aura_gifts.session_date` (la fecha local de la sesión), no `created_at`. Solo cuentan los `vigente`. Dada = `giver_user_id` el alumno, recibida = `receiver_user_id` el alumno, sin distinguir si dio un profe o un alumno.
3. **Aura ganada y movimientos de Aura**: la ventana usa `created_at` como `[2026-01-01 00:00:00, 2027-01-01 00:00:00)` (cadena SQL, sin zona; D-12 acepta el desfase de horas en el borde del año).
4. **Fecha de ingreso**: `users.created_at` se pasa a fecha con la zona horaria de la sede del alumno (`branches.timezone`, o la de por defecto).
5. **Ruta sin parámetros**: no declara `querystring`, así que cualquier query string se ignora.

## Desvíos del plan

1. **[Rule 3 - bloqueo] `resolveEligibleViewer` exportado.** Estaba como función privada de `service.ts` y la ruta la necesita. Se agregó `export` (un cambio de una palabra); `service.ts` entra en la lista de archivos tocados del plan (no figuraba en `files_modified`).
2. **Caso 6 del test distinto del plan.** El plan decía que dos filas de `completed_sessions` el mismo día no pueden existir por la UNIQUE. No es así: la UNIQUE es `(tenant_id, user_id, day_id)` y la misma fecha se puede repetir con otro `day_id` (una sesión de la app y una presencial, por ejemplo). Por eso `loadYearSummary` pasa las fechas por `distinctDates` (en el plan 01) y `countYearSessions` usa `COUNT(DISTINCT date)`. El test (6) siembra la repetición a propósito y verifica que cuenta una.
3. **Caso 8 del test**: compara con `totalSessions` y también con `totalDaysTrained` de Mi Templo. `totalSessions` cuenta filas, así que la igualdad con el resumen solo vale cuando hay una sesión por día (el test lo siembra así). Con dos sesiones el mismo día, Mi Templo muestra más que el resumen (el resumen cuenta días, no filas). Si Franco quiere que coincidan siempre, es una decisión para el orquestador, no para este plan.

## Sorpresas

- El hero «hora extrema» de la D-28 (20:00 en adelante o antes de las 8) deja `earlyLate` en null y el caso 12 del test lo prueba por HTTP. El caso 12b prueba la otra cara: con hero a las 18:00 y 5 de 12 sesiones a las 7:00, `earlyLate` sale `{ kind: "early", count: 5 }`.

## Known Stubs

Ninguno.

## Commits

- `3027a935f` feat(225-02): consultas del resumen del año
- `dff261ab4` feat(225-02): ruta GET /share/year
- `649410492` test(225-02): integración de GET /share/year

## Self-Check: PASSED

- `el-templo-api/src/modules/share/year-summary.ts`: existe
- `el-templo-api/test/share/year.test.ts`: existe
- commits `3027a935f`, `dff261ab4`, `649410492` presentes en `feat/compartir-logros`
