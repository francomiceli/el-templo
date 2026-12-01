---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 09
subsystem: api
tags: [encuentros, agora, past]
requires: ["221-08"]
provides:
  - "listPastEncuentros(db, ctx, viewer, now) en encuentros/agora-past.ts"
  - "GET /api/members/encuentros/past"
  - "rules.ts: AGORA_PAST_DAYS = 30 y AGORA_PAST_LIMIT = 5"
  - "schemas.ts: memberPastSchema y el tipo PastEncuentro"
key-files:
  created:
    - el-templo-api/src/modules/encuentros/agora-past.ts
    - el-templo-api/test/encuentros/agora-past.test.ts
  modified:
    - el-templo-api/src/modules/encuentros/member-routes.ts
    - el-templo-api/src/modules/encuentros/rules.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 09: encuentros que ya pasaron Summary

`GET /api/members/encuentros/past` devuelve los últimos 5 encuentros del país del alumno que empezaron en los últimos 30 días, con un número que dice la verdad: anotados en un "Asisto", y en un reservable asistentes si se tomó asistencia o reservas si no.

## Commits

- `2078fc4d5` feat(221-09): encuentros que ya pasaron, con cuántos fueron
- (este documento) docs(221-09): resumen del plan

## Firma

```ts
// el-templo-api/src/modules/encuentros/agora-past.ts
export async function listPastEncuentros(
  db: DbInstance, ctx: TenantContext, viewer: MemberViewer | null, now: Date = new Date(),
): Promise<{ items: PastEncuentro[] }>;
```

Consultas: 1 de candidatos (con `tenantWhere` en las dos tablas, país, `activo`, fecha entre hoy menos 30 y mañana, orden descendente, `limit` 15), después en JS `hasStarted` y `canJoin` y corte en 5. Luego `liveCountsByEncuentro` (los "Asisto"), una de asistencias agrupada por horario y fecha, y una de reservas solo para los pares sin asistencia. Máximo 4 consultas más.

## Ruta

`GET /api/members/encuentros/past` (antes de `/:id`, `tenant-scoped`, `assertTenant(..., "encuentros.member.past")`), respuesta con `strictObject` de seis claves por ítem. Forma (la afirma el caso 8 con las claves exactas; los valores salen de los casos 1 y 8 del test, no de una captura cruda):

```json
{"items":[{"id":123,"title":"Asado de ayer","date":"2026-11-30","cover":{"kind":"dibujo","key":null,"url":null},"count":3,"countKind":"anotados"}]}
```

Del equipo: `{"items":[]}` (afirmado con `toEqual`). El cuerpo no contiene `firstName`, `lastName`, `photoUrl`, `userId` ni el nombre ni el apellido de ningún anotado (afirmado con los nombres reales leídos de la base).

## Manifiesto ISO-01

`ENTRADAS_BASELINE` 627 a **628** (título del `it` y línea de historia), en el mismo commit que la ruta.

## Hallazgos verificados

1. **`leave` después de empezado:** `signup-service.ts` L490-499 lanza `ENCUENTRO_EMPEZADO` si el encuentro ya empezó (la baja solo se rechaza si hay inscripción viva). Entonces el número de anotados de un pasado es el del momento de empezar y no cambia después. No se tocó `leave`.
2. **Reservas de una clase pasada (supuesto de DP-19):** `reservableSlotCounts` (`going`) cuenta `reservado`, `qr_escaneado` y `confirmado`. Pero `jobs/mark-no-shows.ts` L188 pasa a `no_show` toda reserva `reservado` de un día anterior que nadie validó (a las 22:00 de la sede). Es decir, al día siguiente de la clase `going` quedaría corto, aunque esas personas sí se habían anotado. Un test con una reserva `reservado` sembrada habría dado 3 con `reservableSlotCounts` y ocultado el problema.

## Desviaciones

**[Plan 09, paso 4] Reservas pasadas contadas en `agora-past.ts`.** Evidencia: `el-templo-api/src/jobs/mark-no-shows.ts:188` (`.set({ status: "no_show" })` sobre las `reservado` con `bookingDate < today`). Resolución conservadora, tal como el paso 4 indica ante una diferencia: NO se tocó `reservableSlotCounts` (la usa la tarjeta). `bookingsByPair` cuenta, para los pares sin asistencia, las reservas no de prueba de cuentas no borradas en `reservado`, `qr_escaneado`, `confirmado` y `no_show`. La espera (`lista_espera`) y las canceladas no cuentan. El caso (4) siembra cinco reservas (`reservado`, `confirmado`, `no_show`, `lista_espera`, `cancelado`) y espera 3.

Otras notas:

1. Techo de fechas = mañana (no hoy): la zona de España va por delante de la del gimnasio y un encuentro de "mañana" para uno puede haber empezado ya para el otro. Lo que no empezó lo saca `hasStarted`.
2. Un reservable cuyo grupo no tiene horario (el horario fue borrado, `schedule_id` en NULL por `ON DELETE SET NULL`) dice `count` 0 y "anotados" (caso 4b).
3. "Fueron" cuenta cuentas distintas (`COUNT(DISTINCT member_id)`) de cuentas no borradas, incluidas las visitas Wellhub, porque son personas que fueron a la clase.

## Resultados exactos

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| `tsc -p tsconfig.test-check.json` | terminó (salida 2), 639 líneas = línea de base, 0 líneas de `agora-past`, `agora-seen`, `iso-01`, `tenant-manifest` |
| prettier `--check` de `encuentros/*.ts` y los tres tests | limpio |
| `grep -c 'firstName\|lastName\|photoUrl' agora-past.ts` | 0 |
| `agora-past.test.ts` RED (antes de implementar) | 14 fallados, 1 pasado (el 401) |
| `agora-past.test.ts` GREEN | 15 de 15, 41 s |
| `iso-01-manifiesto.test.ts` | 13 de 13, 33 s |

## Mutaciones (copia al scratchpad y `cmp` tras restaurar: RESTORED y RESTORED2)

| # | Mutación | Resultado |
|---|---|---|
| a + b + c | una corrida: (a) un reservable sin asistencia devuelve "fueron"; (b) sin el filtro `status = activo`; (c) sin la condición del país | MORDIERON, 4 fallados de 15: (a) rompió (4); (b) rompió (6a); (c) rompió (6b) y (6c) |
| d + e (extra) | una corrida: (d) sin `no_show` entre los estados de reserva; (e) sin el filtro `canJoin` | MORDIERON, 2 fallados de 15: (d) rompió (4); (e) rompió (6d) |

Restaurado y vuelto a correr: 15 de 15.

## Tests nuevos (15)

"Asisto" con 3 `asiste`, 1 `espera` y 1 `baja` (3 anotados), "Asisto" vacío, reservable con asistencia (2 "fueron" aunque haya 3 reservas y otra asistencia de otra fecha), reservable sin asistencia con `no_show` y sin espera ni canceladas (3 anotados), reservable sin horario, ventana (29 sí, 31 no, hoy ya empezado sí), tope de 5 y orden del más reciente al más viejo con seis sembrados desordenados, cancelado y futuro, país en los dos sentidos, "solo activos" para inactivo, equipo, 401, otro gimnasio, forma exacta y sin nombres. Sin caso de "alumno sin sede" (`users.branch_id` es NOT NULL).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: T-221-37 (solo números, schema estricto, caso de forma) y T-221-85 (país y `canJoin`, mutaciones c y e) mitigados.

## Para el orquestador

- Para el plan 11 (`/upcoming`): `ENTRADAS_BASELINE` está en **628**; suma 1 y queda en 629.
- Si el plan 10 (armado por lotes) quiere reusar el conteo de reservables, tiene que saber que `reservableSlotCounts` no sirve para clases pasadas (ver desviación).
- Para el UAT: el cierre de las 22:00 que pasa a `no_show` solo corre por sede en producción. Comprobar en un encuentro reservable real de ayer que "anotados" coincide con las reservas de Reservas, incluidas las ausentes.
- `git diff --stat` del plan: solo `member-routes.ts`, `rules.ts`, `schemas.ts`, el manifiesto y su test, más los archivos nuevos. Sin `signup-service.ts`, `push.ts`, `admin-service.ts`, `agora-seen.ts`, `queries.ts`, `member-read-service.ts`, `el-templo-app/` ni `el-templo-admin/`.
- Los rojos previos (`gifts-push`, `gift-eligibility`, `level-display`) no se tocaron ni se corrieron.
- Worktree: sin cambios sin commitear fuera de este documento.

## Self-Check: PASSED

Commit `2078fc4d5` presente en el log de la rama; `agora-past.ts` y `agora-past.test.ts` existen.
