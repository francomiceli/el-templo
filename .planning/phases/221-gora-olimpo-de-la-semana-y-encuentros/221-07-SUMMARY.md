---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 07
subsystem: api
tags: [encuentros, country, admin_sede, push, timezone]
requires: ["221-06"]
provides:
  - "El alta y la edición del panel ya no piden ni validan sedes convocadas (un pedido viejo con scopeBranchIds se acepta y se ignora)"
  - "countryTimezone(db, ctx, country) y resolveEncuentroTimezone(placeBranchId, countryTz, info) en encuentros/queries.ts"
  - "visibleToScope(row, { enforced, country }) en admin-service.ts (reemplaza a touchesBranches)"
  - "activeMembersInCountry(db, ctx, country) en push.ts: los avisos de un encuentro van a todo su país"
key-files:
  modified:
    - el-templo-api/src/modules/encuentros/admin-service.ts
    - el-templo-api/src/modules/encuentros/admin-routes.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/src/modules/encuentros/queries.ts
    - el-templo-api/src/modules/encuentros/push.ts
    - el-templo-api/test/encuentros/_fixtures.ts
    - el-templo-api/test/encuentros/admin-create.test.ts
    - el-templo-api/test/encuentros/admin-edit.test.ts
    - el-templo-api/test/encuentros/push.test.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 07: panel de gerencia sin sedes convocadas y avisos por país Summary

Las sedes convocadas dejaron de existir en la API: el panel no las pide, un administrador de sede ve los encuentros de su país (y, sin sedes asignadas, ninguno), la zona de un "otro lugar" sale del país del encuentro y los avisos van a todo el país.

## Commits

- `9313e28f0` feat(221-07): el panel crea encuentros sin sedes convocadas
- `b14909ea7` feat(221-07): los avisos de un encuentro van a todo su pais
- (este documento) docs(221-07): resumen del plan

## Qué se hizo

- `queries.ts`: `countryTimezone` (zona de la sede activa y no virtual de menor id del país, o `DEFAULT_TENANT_TIMEZONE`) y `resolveEncuentroTimezone(placeBranchId, countryTz, info)`: la zona de la sede del lugar o, si no hay, la del país. Se cierra la nota del plan 05 (un "otro lugar" de España ya no hereda la zona argentina).
- `schemas.ts`: `scopeBranchIds` sale de `required` del alta; en alta y edición queda como propiedad sin `minItems` ("se acepta de un panel viejo y se ignora"). `CreateEncuentroBody.scopeBranchIds` pasa a opcional. El detalle sigue devolviendo `scopeBranchIds` y `country`.
- `admin-service.ts`:
  - Se borró `assertScope` y sus dos mensajes. `createGroup` guarda `scopeBranchIds: []`, pide `branchInfo` solo del lugar y calcula la zona DESPUÉS de resolver el país. `addDates` guarda `[]` en las fechas nuevas.
  - `updateEncuentro`: se borró el bloque "solo se suman". El campo no cuenta como cambio: un PATCH con solo `scopeBranchIds` da 400 "No hay nada para cambiar."; con un título más `scopeBranchIds` cambia solo el título. Al cambiar el lugar, la zona sale de `countryTimezone(tx, ctx, e.country)`.
  - `visibleToScope(row, { enforced, country })` reemplaza a `touchesBranches`. Orden: (1) `enforced === null` ve todo; (2) `enforced.length === 0` devuelve falso, ANTES del país; (3) ve si el lugar es una de sus sedes o si `row.country === scope.country` (y el país no es `null`). Los tres llamadores (`listAdminAttendees`, `list`, `getDetail`) pasan por un helper privado `canSee`, que arma `{ enforced: enforcedBranchIds(scope), country: scope.country }`.
- `push.ts`: `activeMembersInCountry` (mismo "activo": rol `member`, estado `activo`, no borrado; `innerJoin` a `branches` con `tenantWhere` en el `on` y `eq(branches.country, country)`). La publicación usa `first.country` y el último llamado `e.country`. Se borró el cálculo de `scope`.
- `admin-routes.ts`: solo el comentario de cabecera que decía "convocan alguna de sus sedes" (obsoleto).

## Resultados exactos

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p el-templo-api/tsconfig.json` (tras cada tarea) | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` (tras cada tarea) | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| `tsc -p tsconfig.test-check.json` | terminó (salida 2), 639 líneas = igual que la línea de base, 0 líneas de `_fixtures`, `admin-create`, `admin-edit` y `push.test` |
| prettier `--check` de los 9 archivos tocados | limpio |
| `admin-create.test.ts` RED (antes de implementar) | muchos rojos (el pedido sin `scopeBranchIds` daba 400), incluidos (e)(e2)(e4)(e5) y (h)(h2)(h3)(h4) |
| `admin-create.test.ts` GREEN | 44 de 44, 129 s (antes 41: se reemplazaron 3 casos por 5 y se sumaron h4) |
| `admin-edit.test.ts` GREEN | 23 de 23, 61 s (antes 21: el caso 6 pasó a tres casos, 6, 6b y 6c) |
| `push.test.ts` GREEN | 15 de 15, 53 s (antes 13: se sumaron c3 y f1b) |
| grep de aceptación de la tarea 1 (`assertScope`, `touchesBranches`, "Elegí al menos una sede", "solo se pueden sumar" fuera de comentarios) | 0 (la única coincidencia de "Elegí al menos" es `rules.ts` "una fecha", que no es el mensaje de sedes) |
| grep de aceptación de la tarea 2 (`scopeBranchIds`, `activeMembersInBranches` en `push.ts`, fuera de comentarios) | 0 |
| `git diff --stat` sobre `src/db/` y `test/migrations/` | vacío |

No se corrieron `member-read`, `signup` ni `consent-country`: este plan no los toca (solo `resolveEncuentroTimezone` cambió de firma y esos archivos no lo usan).

## Mutaciones (copia al scratchpad y `cmp` tras restaurar: RESTORED, RESTORED y RESTORED_C, RESTORED_D)

| # | Mutación | Resultado |
|---|---|---|
| a + b | una corrida de `admin-create`: (a) `visibleToScope` devuelve `true` siempre; (b) `countryTimezone` devuelve siempre `DEFAULT_TENANT_TIMEZONE` | MORDIERON, 4 fallados de 44: (a) rompió (h2), (h3) y (h4); (b) rompió (e5) (zona de España) |
| c | `visibleToScope` sin el paso 2 (`enforced.length === 0`), sola | MORDIÓ: 1 fallado de 44, justo (h4) "admin_sede SIN sedes asignadas no ve nada" (43 pasados). Es la guarda de privacidad: sin ella, un administrador sin sedes ve lista, detalle y nombres de los anotados de su país |
| d | `push.ts`: sin `eq(branches.country, country)` en `activeMembersInCountry` | MORDIÓ: 5 fallados de 15: (a), (c2), (c3), (f), (f1b) |

La mutación (a) se hizo con `return true` al principio de la función (en lugar de solo el último `return`) porque así también prueba que el caso (h4) depende de la guarda; la mutación (c) se corrió sola para atribuir (h4) a la guarda. En el control previo del caso (h4), el mismo usuario con su sede asignada sí ve la lista (2 encuentros) y los anotados con apellido (200), así que el 404 posterior no es un falso verde.

## Tests de la 219 que se ajustaron (ninguno se borró sin reemplazo)

| Archivo | Caso | Cambio y motivo |
|---|---|---|
| `_fixtures.ts` | `validCreateBody` | Ya no manda `scopeBranchIds` |
| `admin-create.test.ts` | (e) "sin sedes convocadas da 400" | Reemplazado por (e): sin `scopeBranchIds` da 201 y la base guarda `[]` |
| `admin-create.test.ts` | (e2) sede de otro gimnasio en las convocadas da 400 | Reemplazado por (e2): un panel viejo con `scopeBranchIds` (incluida una sede de otro gimnasio) da 201 y se ignora. La parte "lugar de otro gimnasio da 400" sigue, ahora en (e3) |
| `admin-create.test.ts` | (e3) convocadas ordenadas y sin repetir | Reemplazado por (e4) (las fechas guardan `[]`) y (e5) (zona de un "otro lugar": España y Argentina) |
| `admin-create.test.ts` | (h2) | De "lee solo lo que convoca su sede" a "lee los de su país, de cualquier sede, y no los de otro país" |
| `admin-create.test.ts` | (h3) | De "un encuentro que convoca varias sedes" a "un 'otro lugar' lo ve el administrador de su país y no el de otro país" |
| `admin-create.test.ts` | (l2) | La sede del gimnasio 1 ya no se prueba como "convocada" sino como lugar (`placeBranchId`): sigue dando 400 |
| `admin-create.test.ts` | nuevo (h4) | Administrador de sede SIN sedes asignadas: lista vacía, detalle 404 y anotados 404, sin ningún apellido en la respuesta |
| `admin-edit.test.ts` | (6) "las sedes convocadas solo se suman" | Reemplazado por (6) PATCH con solo `scopeBranchIds` da 400 "No hay nada para cambiar.", (6b) título más `scopeBranchIds` cambia el título y deja la lista guardada, y (6c) cambiar el lugar de una sede a "otro lugar" deja la zona del país |
| `admin-edit.test.ts` | (11) | La "otra sede" que no veía el administrador de sede pasa a ser un encuentro de España. Se suma una "otra sede de su país" que sí ve |
| `push.test.ts` | (a) | De "convocada" a "todo el país": entra el alumno de otra sede de Argentina (4 encolados en vez de 3), no el de España |
| `push.test.ts` | (c2) | De "las sedes convocadas se suman entre fechas" a "la lista vieja de sedes de cada fecha no cuenta" |
| `push.test.ts` | (f) | Entra el alumno de otra sede de Argentina, no el de España. Nuevo (f1b): el último llamado de un encuentro de España llega a España y a nadie de Argentina |
| `push.test.ts` | nuevo (c3) | Publicación de un encuentro de España: a los de España, a nadie de Argentina |
| `push.test.ts` | (h) | El encuentro del otro gimnasio se siembra con `country: "AR"` y la lista vacía (antes `[gym2.branchId]`) |

`push.test.ts` suma una sede de España en su `beforeAll` y la borra en el `afterAll` después de `cleanAllTestData`. No hay caso de "alumno sin sede": `users.branch_id` es NOT NULL.

## Lectores vivos de `scope_branch_ids` en `el-templo-api/src/modules/encuentros/`

Resultado del `grep -rn "scopeBranchIds\|scope_branch_ids"`, una línea por aparición:

- `admin-service.ts:380` y `:936`: ESCRITURA de `[]` en las dos altas (alta y sumar fechas). La columna se conserva y se sigue escribiendo (NOT NULL), solo que vacía.
- `admin-service.ts:539` y `:541`: comentario y filtro que excluye `scopeBranchIds` de lo que cuenta como cambio en la edición.
- `admin-service.ts:1164`: LECTURA solo para devolverlo en `buildDetail` (compatibilidad con una pestaña vieja). No decide nada.
- `schemas.ts:48`, `:70`, `:115`, `:295`, `:432`, `:474`: tipos y schemas (alta, edición, detalle).

Ningún código de `encuentros/` lee la columna para decidir visibilidad, audiencia ni zona. Fuera de `encuentros/`, `scope_branch_ids` sigue vivo en `communications/*` (novedades, avisos, avisos de TV), `notifications/rules.ts` y `routes.ts`, `tv/service.ts` y los schemas `communications.ts` y `notifications.ts`: son otras tablas con su propio alcance y el plan los excluye. La columna `encuentros.scope_branch_ids`, la migración 0364 y su test no se tocaron.

## Desviaciones

1. **Helper `canSee` (menor).** El plan pide que los tres llamadores pasen `{ enforced: enforcedBranchIds(scope), country: scope.country }` a `visibleToScope`. Se armó una sola vez en un método privado `canSee(row, scope)` de la clase y los tres lo usan (evita repetir el objeto tres veces). La regla vive en `visibleToScope`.
2. **`admin-routes.ts`.** No estaba en `files_modified`: se cambió solo el comentario de cabecera que describía el alcance viejo por sede.
3. **Fixture `seedEncuentro`.** Se dejó sin tocar: sigue sembrando `scopeBranchIds: [branch.id]` por defecto (es dato viejo sembrado a propósito; ningún código lo lee). Los casos nuevos lo pasan en `[]` cuando importa.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas ni superficie nuevas. T-221-29, T-221-84, T-221-31, T-221-32 y T-221-33 quedan mitigados con las mutaciones (a), (c), (d), el caso "panel viejo" y (b). T-221-30 queda aceptado (un administrador de sede ve todo su país, sigue sin poder escribir): anotado para Franco (DP-12).

## Para el orquestador

- **Nombres exportados:** `countryTimezone(db, ctx, country): Promise<string>` y `resolveEncuentroTimezone(placeBranchId, countryTz, info)` en `encuentros/queries.ts`; `visibleToScope(row: { country; branchId }, scope: { enforced; country }): boolean` (exportada) en `encuentros/admin-service.ts`; `activeMembersInCountry` es privada de `push.ts`.
- **Para el plan 13 (admin):** el pedido de alta ya no necesita `scopeBranchIds`; el campo se sigue aceptando y se ignora. Un PATCH con solo ese campo da 400 "No hay nada para cambiar." El comentario de `el-templo-admin/src/config/templo-config.ts` (L233-237, "solo de las sedes convocadas") sigue desactualizado: es del plan 13.
- **Efecto visible para Franco (DP-12):** un `admin_sede` ahora ve los encuentros de TODO su país (antes solo los que convocaban su sede). Un `admin_sede` sin sedes asignadas no ve ninguno (guardado con el caso h4).
- **Datos viejos:** un encuentro de producción con `scope_branch_ids` distinto de `[]` sigue guardado y nadie lo lee. Para los avisos de encuentros ya publicados, no cambia nada (el aviso de publicación se reclama una sola vez); el último llamado de fechas futuras sale ahora al país entero, no a las sedes que estaban convocadas.
- Los rojos previos (`gifts-push`, `gift-eligibility`, `level-display`) no se tocaron ni se corrieron.
- Worktree: sin cambios sin commitear fuera de este documento.

## Self-Check: PASSED

Commits `9313e28f0` y `b14909ea7` presentes en el log de la rama; los nueve archivos listados tienen los cambios descritos.
