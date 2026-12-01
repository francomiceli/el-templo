---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 06
subsystem: api
tags: [encuentros, country, visibility, signup]
requires: ["221-05"]
provides:
  - "loadMemberViewer(db, ctx, userId): Promise<MemberViewer | null> y el tipo MemberViewer en encuentros/queries.ts"
  - "Mi Templo (/next), la página del encuentro (/:id y /:id/attendees), anotarse y darse de baja siguen la regla del país"
key-files:
  modified:
    - el-templo-api/src/modules/encuentros/queries.ts
    - el-templo-api/src/modules/encuentros/member-read-service.ts
    - el-templo-api/src/modules/encuentros/signup-service.ts
    - el-templo-api/src/modules/encuentros/errors.ts
    - el-templo-api/test/encuentros/member-read.test.ts
    - el-templo-api/test/encuentros/signup.test.ts
    - el-templo-api/test/encuentros/consent-country.test.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 06: el alumno ve y se anota a los encuentros de su país Summary

Lo único que separa un encuentro del lado del alumno es el país: lo ve, lo abre y se anota cualquiera del mismo país (de la sede que sea), y nadie de otro. "Quien mira" se lee en un solo lugar, `loadMemberViewer`.

## Commits

- `fa5ae77a4` feat(221-06): el alumno ve los encuentros de todo su país
- `ef5b1e33a` feat(221-06): cualquiera se anota a un encuentro de su país
- (este documento) docs(221-06): resumen del plan

## Qué se hizo

- `queries.ts`: `MemberViewer = { userId; status: string | null; branchId: number | null; country: string | null }` y `loadMemberViewer(db: DbOrTx, ctx, userId)`. Es el `select` de `users` con `tenantWhere`, más un `leftJoin` a `branches` (con `tenantWhere(schema.branches, ctx)` en el `on`). Devuelve `null` si no es `member` o está borrado. `country` = `null` solo si `branchId` es `null`; si hay sede, el país de la sede (`"AR"` si la fila de la sede no vino).
- `member-read-service.ts`: `loadViewer` es una línea (`loadMemberViewer(this.fastify.db, ...)`); `ViewerRow` es alias de `MemberViewer`. `getNext` filtra con `eq(schema.encuentros.country, viewer.country)` (el `or(..., inArray(id, liveIds))` y el `if (!reach)` quedan como estaban). `loadVisible` usa `sameCountry(encuentro.country, viewer.country)`. Se borró el `JSON_CONTAINS` y el import de `sql`. Comentarios de cabecera y docblocks actualizados.
- `signup-service.ts`: `loadViewer(tx, ...)` llama a `loadMemberViewer(tx, ...)` dentro de la transacción y lanza `ENCUENTRO_NO_ENCONTRADO` si da `null`. `attend` y `leave` usan `!sameCountry(encuentro.country, viewer.country)`. Orden de los controles sin cambio (en `attend` después de "ya está anotado"; en `leave` solo sin inscripción viva).
- `errors.ts`: solo el comentario.

## Resultados exactos

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p el-templo-api/tsconfig.json` (tras cada tarea) | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` (tras cada tarea) | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| `tsc -p tsconfig.test-check.json` (dos veces) | terminó (salida 2), 639 líneas = igual que la línea de base, 0 líneas de `member-read`, `consent-country`, `encuentros/signup`, `encuentros/queries` |
| prettier `--check` de los 8 archivos tocados | limpio |
| `grep -vE '^\s*(//\|\*\|/\*)' member-read-service.ts \| grep -c 'scopeBranchIds\|scope_branch'` | 0 (igual para `signup-service.ts`) |
| mismo filtro, `grep -c "from(schema.users)"` en `member-read-service.ts` y `signup-service.ts` | 0 y 0 |
| `grep -c "sameCountry("` / `grep -c "schema.encuentros.country"` en `member-read-service.ts` | 1 / 1 |
| `test/encuentros/member-read.test.ts` RED (antes de implementar) | 5 fallados, 13 pasados |
| `test/encuentros/member-read.test.ts` GREEN | 18 de 18, 51 s |
| `test/encuentros/consent-country.test.ts` | 5 de 5, 38 s |
| `test/encuentros/signup.test.ts` RED | 4 fallados, 17 pasados |
| `test/encuentros/signup.test.ts` GREEN | 21 de 21, 46 s |

`git diff --stat` del plan: solo `queries.ts` (suma `MemberViewer` y `loadMemberViewer`, nada más), `member-read-service.ts`, `signup-service.ts`, `errors.ts` (comentario) y los tres tests. Sin `admin-service.ts`, `push.ts`, `schemas.ts`, `attendees.ts`, rutas, `el-templo-app/` ni `el-templo-admin/`.

## Mutaciones (copia al scratchpad y `cmp` tras restaurar: RESTORED en todas)

| # | Mutación | Resultado |
|---|---|---|
| a + b | una corrida de `member-read`: (a) `getNext` con `gte(encuentroDate, yesterday)` en lugar del filtro del país; (b) `loadVisible` con `reachable = true` | MORDIERON: 4 fallados de 18: (1), (13), (14c), (14d) |
| b sola | `loadVisible` con `reachable = true` | MORDIÓ: 2 fallados: (13) y (14c) (los 404 de otro país). Se corrió aparte para atribuir cada falla |
| c | `attend`: sin el control del país | MORDIÓ: 3 fallados: (12), (16b), (16c) |
| d (extra, no pedida) | `leave`: sin el control del país | MORDIÓ: 1 fallado: (16d) |

Atribución de (a): (1), (14d) y la parte de `/next` de (13)/(14c) caen solo si el filtro de `getNext` no corta; (14d) no tiene otra forma de fallar.

## Tests existentes de la 219 que se ajustaron (ninguno se borró)

| Archivo | Caso | Cambio y motivo |
|---|---|---|
| `member-read.test.ts` | (1) "convocado a la sede" | Ahora "(1) /next devuelve el más cercano del país, con cuántos van (221 D-21)". El encuentro "De otra sede" (a 2 días, `scopeBranchIds: [branchA + 100000]`) pasa a "De otro país" (`country: "ES"`, lugar en una sede de España): la regla vieja afirmaba que otra sede no entraba, la nueva que otro país no entra |
| `member-read.test.ts` | (13) "sede no convocada, otro gimnasio e id inexistente" | Ahora "(13) otro país, otro gimnasio e id inexistente dan el mismo 404 (221 D-21)". `elsewhere` se siembra con `country: "ES"` y lugar en la sede de España |
| `signup.test.ts` | (12) "no convocado, de otro gimnasio, cancelado y reservable" | Ahora "(12) de otro país (221 D-22), de otro gimnasio, cancelado y reservable". Lo "no convocado" pasa a un encuentro de España |
| `consent-country.test.ts` | escenario de los casos (1) a (4) y caso (5) | Sembraban `scopeBranchIds: [branchAr, branchEs]` y `[branchAr]`. Pasan a `country: "AR"`. Los casos (1) a (4) (un encuentro con anotados de dos países) siguen igual: el alumno de España los ve por su inscripción viva sembrada, que es el único modo en que dos países coinciden en un encuentro (D-22). Se actualizó el comentario de cabecera y el nombre del `describe` |

Escenario que dejó de existir: "un encuentro que convoca sedes de DOS países a la vez" (D-22: un encuentro tiene un solo país). En producción solo puede quedar por inscripciones viejas, y eso es lo que cubre el escenario reescrito.

Nota sobre números de línea: el plan cita `member-read.test.ts` L190/L629/L648 y `signup.test.ts` L508/L531; el código real tenía `scopeBranchIds` de otra sede solo en (1) y (13) de `member-read` y en (12) de `signup` (L648 y la línea equivalente de `signup` son `scopeBranchIds: [gym2.branchId]` del encuentro del OTRO gimnasio, que se queda: ahí lo que separa es el gimnasio, no el país). `signup.test.ts` no tenía un caso de "baja sin inscripción en una sede no convocada"; el de la baja de otro país es nuevo (16d).

## Tests nuevos

- `member-read.test.ts` (14a a 14e): sede B abre un encuentro de la sede A (`/:id` y `/attendees` en 200); D-23 el próximo es el de 5 días de otra sede aunque haya otro a 10 días en la propia; España no ve Argentina y Argentina no ve España (`/next`, `/:id`, `/:id/attendees`), con el cuerpo del 404 igual al de un id inexistente; `/next` de un alumno de España con solo un encuentro de Argentina da `{ encuentro: null }`; inscripción viva en un encuentro de otro país: lo sigue viendo en `/:id` y `/next`.
- `signup.test.ts` (16a a 16f): sede B se anota en la sede A (200, `asiste`, +1 de Aura); España en Argentina (404, sin inscripción, sin fila de Aura, balance 0); Argentina en España (404) y el alumno de España sí se anota en su propio país; baja sin inscripción en otro país (404); baja con inscripción viva en otro país (200, queda `baja`); baja sin inscripción en otra sede del mismo país (200 idempotente).
- Sedes de los tests: `branchB` (Argentina) y `branchEs` (España) se crean en `beforeAll` con `tenantValues(ENC_CTX, ...)` y se borran en `afterAll` DESPUÉS de `cleanAllTestData`.
- Sin caso de "alumno sin sede": `users.branch_id` es NOT NULL. La regla sin país queda en el unit `sameCountry(x, null)` del plan 05.

## Desviaciones

Ninguna de fondo. Lo único que se aparta de la letra: la mutación (b) se corrió también sola (más una (d) extra sobre `leave`) para atribuir cada falla, y se explicó arriba dónde los números de línea del plan no coincidían con el código real.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no se agregó superficie nueva (mismas rutas, mismas respuestas).

## Para el orquestador

- **Firma exacta para los planes 07 a 11** (`el-templo-api/src/modules/encuentros/queries.ts`):
  ```ts
  export interface MemberViewer {
    userId: number;
    status: string | null;
    branchId: number | null;
    country: string | null; // null solo si no tiene sede (no pasa: branch_id es NOT NULL)
  }
  export async function loadMemberViewer(
    db: DbOrTx, // DbInstance | AuraTx: conexión o transacción
    ctx: TenantContext,
    userId: number,
  ): Promise<MemberViewer | null>; // null = no es un alumno vivo del gimnasio (equipo, borrado, ajeno)
  ```
  `DbOrTx` ya estaba exportado de `queries.ts`. `member-read-service.ts` y `signup-service.ts` la usan; el resto de la fase no debe armar otro `select` de `users`.
- Para `getNext` con `viewer.country === null` y sin inscripciones vivas devuelve `{ encuentro: null }` (igual que antes con `branchId === null`).
- `buildView` y `loadFaces` siguen usando el `ViewerRow` (alias de `MemberViewer`): el plan 10 puede reescribirlos sin cambiar de tipo.
- Los rojos previos (`gifts-push`, `gift-eligibility`, `level-display`) no se tocaron ni se corrieron.
- Worktree: sin cambios sin commitear fuera de este documento.

## Self-Check: PASSED

Commits `fa5ae77a4` y `ef5b1e33a` presentes en el log de la rama; los siete archivos listados existen y tienen los cambios descritos.
