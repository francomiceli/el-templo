---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 03
subsystem: api
tags: [olimpo, aura, migration, privacy, integration-tests]
requires: ["221-02"]
provides:
  - "migración 0368: índice idx_aura_transactions_tenant_created (tenant_id, created_at)"
  - "olimpoMemberRows: quiénes están en el Olimpo de un país, por lotes y con todas las reglas de visibilidad"
  - "weeklyAuraTotals / weeklyAuraTotalsQuery: suma semanal por alumno con el último movimiento contado"
affects: [221-04, 221-12]
key-files:
  created:
    - el-templo-api/src/db/migrations/0368_aura_transactions_tenant_created_index.sql
    - el-templo-api/src/modules/aura/olimpo-totals.ts
    - el-templo-api/test/migrations/0368-aura-transactions-created-index.test.ts
    - el-templo-api/test/aura/olimpo-members.test.ts
    - el-templo-api/test/aura/olimpo-totals.test.ts
  modified:
    - el-templo-api/src/db/schema/aura-transactions.ts
    - el-templo-api/src/modules/scheduling/community-service.ts
decisions: []
requirements: [COM-01, COM-03, COM-05]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 03: Índice, quiénes están y suma semanal Summary

Migración 0368 con el índice por gimnasio y fecha del libro de Aura, `olimpoMemberRows` (la única puerta de privacidad de la lista del Olimpo, con recorte opcional por ids) y `weeklyAuraTotals` (una consulta agrupada que usa el índice nuevo). Todavía no hay ruta: nadie fuera de los tests llama a esto.

## Qué se hizo

- Comprobado al empezar: existen `olimpo-tables.ts`, `olimpo-week.ts` y `ledger-references.ts` (plan 02); los 62 tests unitarios del plan 02 constan verdes en su SUMMARY. HEAD de partida `d50791df6`.
- Número de migración: `git fetch origin` sin errores. `origin/master` y `origin/staging` llegan a `0366` (y `0362` antes), la rama a `0367`. **0368 libre**, no se corrió ningún número (los planes 05 y 08 siguen con 0369 y 0370).
- Tarea 1: `0368_aura_transactions_tenant_created_index.sql` (una sola sentencia `CREATE INDEX`, comentario sin `;`, sin datos), reflejado en `schema/aura-transactions.ts` y test de la migración.
- Tarea 2: `olimpoMemberRows` en `community-service.ts` y `branchTimezone` en `ViewerCommunityState`.
- Tarea 3: `olimpo-totals.ts` y su test.

## Commits

- `14f5805da` feat(221-03): índice por fecha del libro de Aura (migración 0368)
- `ecf5cece2` feat(221-03): quiénes están en el Olimpo, por lotes y con todas las reglas de visibilidad
- `df6e46165` feat(221-03): suma semanal del Olimpo sobre el libro de Aura
- `f35d317ea` refactor(221-03): comentario de olimpo-totals sin nombrar funciones de reloj de MySQL (un comentario nombraba `NOW()` y rompía el grep de aceptación)
- el commit de este SUMMARY: `docs(221-03): resumen del plan`

## Exports nuevos (firmas exactas, para el plan 04)

`el-templo-api/src/modules/scheduling/community-service.ts`

```ts
export interface OlimpoMemberRow {
  userId: number; branchId: number | null; branchTimezone: string;
  firstName: string; lastInitial: string | null;
}
export async function olimpoMemberRows(
  db: DbInstance, ctx: TenantContext,
  input: { country: string; now?: Date; userIds?: readonly number[] },
): Promise<OlimpoMemberRow[]>;
// ViewerCommunityState suma: branchTimezone: string
```

`el-templo-api/src/modules/aura/olimpo-totals.ts`

```ts
export interface OlimpoTotal { aura: number; lastAt: number /* ms */; lastId: number }
export function weeklyAuraTotalsQuery(db, ctx, table: OlimpoTableDef, window: { from: Date; to: Date });
export async function weeklyAuraTotals(db, ctx, table, window): Promise<Map<number, OlimpoTotal>>;
```

`OlimpoTotal` es estructuralmente `OlimpoEntry` sin `userId`: el plan 04 arma `{ userId, ...total }` para `rankOlimpo`.

## Resultado exacto de cada comando

| Comando                                                                                                       | Resultado                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/migrations/0368-aura-transactions-created-index.test.ts` (1.ª corrida, rearmó la plantilla)             | 3 de 3, 219 s en total (tests 32 s)                                                                                                                                                                              |
| `test/aura/olimpo-members.test.ts`                                                                            | 17 de 17, 46 s (1.ª corrida, verde a la primera)                                                                                                                                                                 |
| `test/aura/olimpo-totals.test.ts` 1.ª corrida                                                                 | 30 de 31, 48 s: el único rojo era un error del test (la ruta de anular un regalo devuelve 204, el test esperaba 200)                                                                                             |
| `test/aura/olimpo-totals.test.ts` 2.ª corrida (corregido a 204)                                               | 31 de 31, 47 s                                                                                                                                                                                                   |
| `tsc --noEmit -p el-templo-api/tsconfig.json`                                                                 | 0 errores (tras cada tarea y al final)                                                                                                                                                                           |
| `pnpm --dir el-templo-api lint:tenant`                                                                        | `DISCREPANCIAS: 0` tras cada tarea (320 accesos cubiertos por exenciones, igual que al empezar)                                                                                                                  |
| `tsc --noEmit -p tsconfig.test-check.json` (8 GB, `timeout 500`, tras la tarea 2 y tras la 3)                 | terminó con salida 2 las dos veces: 639 líneas y 263 con `error TS` = línea de base. Cero líneas de `olimpo`, `0368` o `community-service`                                                                      |
| `prettier --check` de los archivos tocados                                                                    | todos con estilo Prettier                                                                                                                                                                                        |
| `grep -nE '^\s*--.*;'` sobre la migración                                                                     | sin líneas                                                                                                                                                                                                       |
| `grep -vE '^\s*--' 0368_*.sql \| grep -ciE 'insert\|update\|delete\|drop\|alter'`                              | 0 (también lo afirma el test de la migración)                                                                                                                                                                    |
| `grep -n "CONVERT_TZ\|NOW()" olimpo-totals.ts`                                                                | sin líneas (después de reescribir un comentario, ver commit `f35d317ea`)                                                                                                                                         |
| `grep -n lastName community-service.ts`                                                                       | una sola línea: `LEFT(${schema.users.lastName}, 1)` dentro de `olimpoMemberRows`                                                                                                                                 |

Tiempo de las corridas de integración: el test de la migración tardó 219 s por la plantilla nueva; el resto 46 a 48 s cada una. Ninguna pasó a segundo plano salvo la primera (la herramienta la movió a los 180 s: se esperó su aviso sin relanzarla). Nunca hubo dos vitest a la vez.

`test/scheduling/consent-exposure.test.ts` no se modificó ni se corrió (el plan no lo pide; `getViewerCommunityState` solo ganó un campo).

## `EXPLAIN` de la suma semanal

Se pudo pedir desde un test con `app.dbPool.query("EXPLAIN " + sql, params)` (el sentinel de tenancy no lo rechazó). Lo cubre el último caso de `olimpo-totals.test.ts` (afirma que `possible_keys` incluye `idx_aura_transactions_tenant_created`). Para el SUMMARY se corrió además una vez, con un test descartable que borré, la consulta real de la tabla `semana` sobre la base de tests:

```
type: range
possible_keys: unique_user_source_ref,idx_aura_transactions_tenant_created
key: idx_aura_transactions_tenant_created
key_len: 8            (tenant_id 4 bytes + created_at 4 bytes)
rows: 1
Extra: Using index condition; Using where; Using temporary
```

Es decir, **usa `idx_aura_transactions_tenant_created`** y lo recorre como rango sobre las dos columnas. `Using temporary` es el `GROUP BY user_id` (la agrupación no la sirve el índice) y se hace sobre las filas de la semana, no sobre el historial. Con `FORCE INDEX` el plan es idéntico. Ojo: la base de tests casi no tiene filas, así que `rows: 1` no dice nada del costo real; lo que prueba es que el optimizador elige el índice nuevo y no `unique_user_source_ref`. NO se midió en producción (el SQL de la migración lo aclara).

## Mutaciones (copia al scratchpad antes, restaurada con `cp` y verificada con `cmp` en todas)

Tarea 2, `community-service.ts` (4 en una corrida, 17 casos: 6 rojos, 11 verdes)

| #   | Mutación                                                  | Resultado                                                                                                                                                                 |
| --- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) | `.inOlimpo` por `.inAttendees`                            | mordió: falla (d)                                                                                                                                                          |
| (b) | quitar la condición del país                              | mordió: falla (h)                                                                                                                                                          |
| (c) | quitar `activeMemberExists`                               | mordió: fallan (j) y (k). También cae (n): el segundo socio del otro gimnasio no tiene plan y sin la condición aparece en la lista de su gimnasio                            |
| (d) | ignorar `userIds` (sin el `inArray`)                      | mordió: falla (o)                                                                                                                                                          |
| (e) | extra, no pedida: quitar el rol `member` y `deletedAt`    | mordió: fallan (l) (equipo con plan y "Acepto") y (m) (cuenta borrada). 15 de 17 verdes. Hecha porque el plan solo mutaba cuatro de los motivos de exclusión                |

Tarea 3, `olimpo-tables.ts` y `olimpo-totals.ts` (3 en una corrida, 31 casos: 5 rojos, 26 verdes)

| #   | Mutación                                                                    | Resultado                                                                                                      |
| --- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| (a) | sacar la rama de la reversa de asistencia del filtro de `semana`            | mordió: fallan "la reversa de una asistencia resta" (sembrada) y el camino real de la asistencia               |
| (b) | sumar `GIFT_REFERENCE.giver` a las referencias de `recibida`                | mordió: fallan "el punto de quien regala no figura en recibida" (sembrado) y el camino real del regalo         |
| (c) | `lt` por `lte` sobre `window.to`                                            | mordió: falla el caso de los bordes (`to` entra y no debía)                                                    |

Todas mordieron a la primera, ninguna se dio por equivalente. Los tres archivos fuente quedaron idénticos a su copia.

## Cobertura de privacidad (obligatoria)

`olimpo-members.test.ts` tiene un caso por cada motivo de exclusión: general apagado (c), Olimpo apagado con el resto prendido (d), "No acepto" (e), oculto por la fecha de corte (f), menor de 18 con las tres partes prendidas a mano (g), de otro país (h, i), sin plan (j), plan de prueba (k), del equipo (l), cuenta borrada (m) y de otro gimnasio (n). Más: el filtro por ids nunca saltea una regla ni deja entrar a uno de otro país (o), la forma de la fila es exactamente `userId, branchId, branchTimezone, firstName, lastInitial` sin ninguna clave de dato personal y el apellido completo no aparece en la respuesta serializada.

## Deviaciones del plan

1. **Test del plan de la consulta con `possible_keys` y no con `key` (decisión).** El plan pide que `possible_keys` incluya el índice. Es lo que afirma el test: afirmar `key` sería frágil con una tabla casi vacía. El `key` real se reporta arriba (corrida única descartable).
2. **Regalo: ruta de anulación devuelve 204.** El test esperaba 200 y fallaba por eso: corregido a 204 (evidencia: `POST /api/admin/aura/gifts/:id/void`, el test del plan 09 de la 215 `gifts-void.test.ts` lo trata igual). No es un cambio de código.
3. **Clase de los caminos reales con `seedSchedule` + `firstBranch` (de `encuentros/_fixtures`) y no con `seedGiftClass`.** `221-EJECUTORES.md` avisa que `seedGiftClass` toma una sede inactiva. Las dos asistencias del regalo se registran por la ruta real `POST /api/admin/attendance/slot/:scheduleId/:date/check-in` con fecha de AYER (clase terminada) y acreditan Aura de verdad. No se usó `seedAttendance`. No se modificaron `gifts-void.test.ts` ni `_gift-fixtures.ts`.
4. **`firstName` es `string` en el contrato pero `users.first_name` admite NULL.** `olimpoMemberRows` devuelve `""` si no tiene nombre (`firstName: row.firstName ?? ""`). El plan 04 puede decidir qué hace con un nombre vacío (el plan 02 de la 220.1 dejó el precedente de no nombrar a nadie). Evidencia: `tsc` marcó `string | null` no asignable a `string` al escribirlo.
5. **País en SQL sin fragmento `sql` en línea.** La condición del país se arma con `or(isNull(...), eq(...))` para AR y `eq(...)` para el resto, así no hace falta una exención `tenant-safe` y `lint:tenant` sigue en 0. Sin sede cuenta como AR, igual que el resto del archivo.
6. **`lastAt` con `.mapWith(createdAt)`.** El driver de Drizzle entrega los TIMESTAMP como texto: `MAX(created_at)` pasa por el decodificador de la columna y vuelve como `Date` (se guarda `getTime()` en ms). Verificado por el caso de `lastAt` del test.
7. **Un commit extra** (`f35d317ea`) por el comentario de `olimpo-totals.ts`. Sin `--amend`, como pide la regla.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas ni accesos a archivos nuevos. Cambio de schema: solo un índice (T-221-11 mitigado con guard estático y una sola sentencia). T-221-07, T-221-08, T-221-09 y T-221-10 mitigados con los tests de arriba. T-221-12 (aceptado): si el alumno ya gastó el Aura cuando se deshace su asistencia, `spend` lanza saldo insuficiente, se registra y no deja fila de reversa, así que la suma semanal no resta esa asistencia. Es el comportamiento previo de la anulación (DP-4), sin cambios.

## Para el orquestador

- **Migración 0368 usada**, sin corrimiento de números. Staging y producción comparten MySQL: el `CREATE INDEX` se aplicará sobre el libro real de producción en el deploy. Es solo índice, sin datos, pero crearlo sobre una tabla grande toma un rato y puede bloquear escrituras en MySQL según la versión (el libro de Aura crece cada día). Recomendable avisarle a Franco antes del deploy.
- Plan 04: el orden es `weeklyAuraTotals` primero (todos los que sumaron, de cualquier país), quedarse con `aura > 0`, después `olimpoMemberRows({ country, userIds })` y la intersección es la compuerta de privacidad. `rankOlimpo` recibe `{ userId, ...OlimpoTotal }` (`lastAt` ya en ms). `olimpoMemberRows` devuelve `branchTimezone` por fila: sirve para elegir la zona de la semana del país (`olimpoWeekWindow` usa UNA zona por consulta). Para el país de quien mira sale `getViewerCommunityState(...).branchCountry` y `.branchTimezone`.
- Fixtures reusables para el plan 04: `seedMemberWithPlan` y `seedSchedule` de `test/encuentros/_fixtures.ts`; el armado de perfiles `ACEPTO`, la sede de España creada en `beforeAll` y borrada en `afterAll`, la fecha de corte por `tenant_settings` y el plan de prueba (`createTestPlan` con `isTrial: true`) de `olimpo-members.test.ts`; el helper `fila(...)` (libro sembrado con `createdAt` y `referenceId` únicos) y los dos caminos reales (regalo y asistencia) de `olimpo-totals.test.ts`.
- Dato para Franco: un alumno de otro gimnasio que se pidiera por `userIds` tampoco entra (`tenantWhere` literal en cada tabla). No se tocaron `tenant-manifest.ts` ni los cinco conteos (no hay tabla ni ruta nuevas).
- Rojos previos sin tocar: `gifts-push` (7), `gift-eligibility` (1), `level-display` de la app (2). No se corrieron.
- Los archivos temporales (copias de mutación, salidas de vitest y del `tsc` de tipos de tests) quedaron en el scratchpad de la sesión. El test descartable del `EXPLAIN` se borró antes de commitear.

## Self-Check: PASSED

- Existen los 5 archivos nuevos y los 2 modificados (`git diff --stat d50791df6 HEAD`: 7 archivos, 1416 inserciones, todos en `el-templo-api/`).
- Existen en `feat/comunidad-2` los commits `14f5805da`, `ecf5cece2`, `df6e46165` y `f35d317ea`.
- No cambió `el-templo-app/`, `el-templo-admin/`, `test/tenant-manifest.ts`, `test/aura/gifts-void.test.ts` ni `test/aura/_gift-fixtures.ts`.
- Las ocho mutaciones restauradas (`cmp` idéntico a la copia). `git status --short` sin cambios míos pendientes antes de este SUMMARY.
