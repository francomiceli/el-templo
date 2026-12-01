---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 05
subsystem: api
tags: [encuentros, country, migration, permissions]
requires: ["221-04"]
provides:
  - "encuentros.country (migración 0369) con relleno repetible"
  - "sameCountry y resolveEncuentroCountry en encuentros/rules.ts"
  - "createGroup(ctx, userId, body, actor, now) fija el país; addDates lo copia; el cambio de lugar a otro país da 400; el detalle devuelve country"
key-files:
  created:
    - el-templo-api/src/db/migrations/0369_encuentros_country.sql
    - el-templo-api/test/migrations/0369-encuentros-country.test.ts
  modified:
    - el-templo-api/src/db/schema/encuentros.ts
    - el-templo-api/src/modules/encuentros/rules.ts
    - el-templo-api/src/modules/encuentros/admin-service.ts
    - el-templo-api/src/modules/encuentros/admin-routes.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/test/encuentros/_fixtures.ts
    - el-templo-api/test/unit/encuentros-rules.test.ts
    - el-templo-api/test/encuentros/admin-create.test.ts
    - el-templo-api/test/encuentros/admin-edit.test.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 05: país del encuentro Summary

Cada encuentro guarda su país en `encuentros.country` (migración 0369 con relleno repetible), y el alta y la edición del panel lo fijan con permisos: quien no es dueño no crea para otro país (403).

## Commits

- `7af82b858` feat(221-05): país del encuentro (migración 0369)
- `09b67fb45` feat(221-05): el alta y la edición del panel fijan el país del encuentro
- (este documento) docs(221-05): resumen del plan

## Migración

Número 0369 verificado libre después de `git fetch origin`: rama hasta 0368, `origin/master` y `origin/staging` hasta 0366. SQL final (sin `;` en los comentarios, dos sentencias):

```sql
ALTER TABLE encuentros
  ADD COLUMN country VARCHAR(2) NOT NULL DEFAULT 'AR' AFTER scope_branch_ids;

UPDATE encuentros e
  LEFT JOIN branches place ON place.id = e.branch_id AND place.tenant_id = e.tenant_id
  LEFT JOIN branches convened ON convened.id = CAST(JSON_UNQUOTE(JSON_EXTRACT(e.scope_branch_ids, '$[0]')) AS UNSIGNED) AND convened.tenant_id = e.tenant_id
  SET e.country = COALESCE(place.country, convened.country, 'AR')
  WHERE e.branch_id IS NOT NULL OR JSON_LENGTH(e.scope_branch_ids) > 0;
```

El archivo lleva además un comentario de cabecera (fase 221, D-21, D-22, DP-9, por qué `scope_branch_ids` se conserva, cómo se rellena y que se puede repetir). Solo agrega una columna y actualiza esa misma columna: nada se borra ni se renombra.

## Resultados exactos

| Comando | Resultado |
|---|---|
| `grep -nE '^\s*--.*;'` sobre el `.sql` | sin líneas |
| no-comentarios con `drop|delete|modify` | 0 |
| `tsc --noEmit -p el-templo-api/tsconfig.json` (tras cada tarea) | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` (tras cada tarea) | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| `tsc -p tsconfig.test-check.json` | terminó, 639 líneas (igual que la línea de base), 0 líneas de `0369`, `_fixtures`, `admin-create`, `admin-edit` ni `encuentros-rules` |
| prettier `--check` de los 7 archivos de código y tests tocados | limpio |
| `test/unit/encuentros-rules.test.ts` (unit) | RED 12 fallados, 35 pasados. Después 47 de 47 |
| `test/migrations/0369-encuentros-country.test.ts` | 7 de 7, 182 s (la primera corrida arma la plantilla) |
| `test/encuentros/admin-create.test.ts` | 41 de 41 (32 de antes + 9 nuevos), 110 s |
| `test/encuentros/admin-edit.test.ts` | 21 de 21 (18 + 3 nuevos), 55 s |
| `test/encuentros/member-read.test.ts` | 13 de 13, 44 s |
| `test/encuentros/signup.test.ts` | 15 de 15, 50 s |
| `test/encuentros/push.test.ts` | 13 de 13, 49 s |
| `test/encuentros/consent-country.test.ts` | 5 de 5, 40 s |

Ningún test existente hubo que ajustar: la columna tiene valor por defecto y las fixtures de siembra no cambiaron de comportamiento. `git diff` de `test/migrations/0364-encuentros.test.ts` vacío. `grep -c assertScope` de `admin-service.ts`: 3 antes, 3 después. No se tocaron `member-read-service.ts`, `signup-service.ts`, `push.ts`, `queries.ts`, `el-templo-app/` ni `el-templo-admin/`.

## Mutaciones (copia al scratchpad y `cmp` tras restaurar)

| # | Mutación | Resultado |
|---|---|---|
| a | `resolveEncuentroCountry`: el pedido gana sobre el lugar (unit) | MORDIÓ: falla "con el lugar en España, el dueño crea para España aunque el pedido y su país digan AR" (1 fallado, 46 pasados) |
| b + c | una sola corrida de `admin-create`: (b) no pasar `country` al `insert`, y (c) quitar los dos controles de "ajeno" de la regla | MORDIERON, 6 fallados de 41: (b) rompió "lugar en España con pedido AR", "en otro lugar con ES", "reservable" y "detalle trae el país"; (c) rompió los dos 403 (lugar en España y en otro lugar con ES) |
| d | `admin-edit`: el control del lugar de otro país cambiado por `if (false)` | MORDIÓ: falla "cambiar el lugar a una sede de otro país da 400" (1 fallado, 20 pasados) |

Las cuatro quedaron restauradas, comprobado con `cmp` (RESTORED / RESTORED2). Mutación de la migración (quitar el `WHERE` del `UPDATE`): no se hizo, porque cambiar un `.sql` obliga a rearmar la plantilla de tests (unos 4 minutos, dos veces) y el plan no la pide. El caso del quinto encuentro (otro lugar, `ES`, lista vacía) fallaría sin el `WHERE`, porque el `COALESCE` caería a `'AR'`.

## Tests nuevos

- Migración: estructura (`varchar(2)`, NOT NULL, default `AR`; `scope_branch_ids` sigue y sigue NOT NULL), dos sentencias, nada destructivo, `WHERE` presente, y el `UPDATE` real extraído con `splitSqlStatements` corrido DOS veces sobre cinco encuentros: lugar en sede de España da `ES`, otro lugar con primera convocada de España da `ES`, otro lugar con lista vacía da `AR`, lugar en Argentina da `AR`, y otro lugar `ES` con `scope_branch_ids = []` se queda `ES`.
- Unit: `sameCountry` (3 comportamientos) y `resolveEncuentroCountry` (10 casos, todos los del plan más "no dueño con su propio país en el pedido").
- Integración, alta (9): AR por lugar, ES por lugar con pedido AR (dueño), 403 de administrador de Argentina con lugar en España sin filas, otro lugar ES (dueño), otro lugar sin país toma el de quien crea, otro lugar ES por administrador 403 sin filas, `country: "BR"` 400 sin filas, reservable con horario de España da ES, detalle con `country`.
- Integración, edición (3): sumar fechas a un encuentro de España copia `ES`, cambiar el lugar a España da 400 con el mensaje exacto y el encuentro no cambia, cambiar a otra sede de Argentina da 200 con `AR`.

## Firma nueva y cómo se prueba

- `EncuentrosAdminService.createGroup(ctx, userId, body, actor: { country: string | null; isOwner: boolean }, now = new Date())`. La ruta pasa `{ country: request.scope.country, isOwner: request.scope.isOwner }`. Único llamador en `src/` y `test/`: la ruta.
- Sede de España en un test: `app.db.insert(schema.branches).values(tenantValues(ENC_CTX, { name, code, country: "ES", isActive: true, timezone: "Europe/Madrid", isVirtual: false })).$returningId()` en el `beforeAll`; se borra en el `afterAll` DESPUÉS de `cleanAllTestData` (`admin-create` y `admin-edit` ya lo hacen).
- Administrador que no es dueño: `createStaffUser(app, { role: "admin", branchId: <sede AR>, ... })` más `getAuthToken`; su `users.country` se deduce de la sede (`AR`). El dueño es `ownerToken(app)` (`admin@test.com`).
- `seedEncuentro(app, { country: "ES", branchId, scopeBranchIds, timezone })` (la opción `country` es nueva, por defecto `"AR"`).

## Desviaciones

Ninguna de fondo. Dos notas:

1. `AdminEncuentroDetail.country` y el schema de respuesta lo declaran como `string` (no `"AR" | "ES"`), como pedía el plan ("texto").
2. La zona horaria de un encuentro "en otro lugar" sigue saliendo de la primera sede convocada (`resolveEncuentroTimezone` no se toca en este plan), así que un "otro lugar" de España creado con `scopeBranchIds` de Argentina hereda hoy la zona argentina. Lo corrige el plan 07, que pasa a la zona del país.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: la superficie nueva es el campo `country` del pedido, ya cubierto por T-221-20/21 (enum en el schema, regla pura, 403).

## Para el orquestador

- **Nombres exportados para los planes 06 y 07:** `sameCountry(encuentroCountry: string, viewerCountry: string | null): boolean` y `resolveEncuentroCountry({ placeCountry, bodyCountry, actorCountry, actorIsOwner }): { ok: true; country: "AR" | "ES" } | { ok: false; reason: "falta" | "ajeno" }` y el tipo `EncuentroCountry`, todos en `el-templo-api/src/modules/encuentros/rules.ts`. Columna `schema.encuentros.country` (`varchar(2)`, NOT NULL, default `'AR'`). `SeedEncuentroOpts.country`.
- **Nota para el UAT (plan 21):** un encuentro viejo que convocaba sedes de DOS países queda con un solo país (el de su lugar o el de su primera sede convocada). Ver cuáles son en producción necesita el OK de Franco porque implica entrar al servidor. Un encuentro viejo "en otro lugar" con la lista de sedes vacía no existe (la lista era obligatoria), así que el relleno los cubre a todos.
- **Dueño sin país:** si `users.country` del dueño es NULL y crea "en otro lugar" sin `country` en el pedido, el alta responde 400 "Elegí el país del encuentro." (regla DP-11). El plan 13 (admin) tiene que preguntar el país en ese caso.
- **Para el plan 07:** `createGroup` sigue exigiendo `scopeBranchIds` (mínimo 1) y llama a `assertScope`; `touchesBranches` y `resolveEncuentroTimezone(placeBranchId, scopeBranchIds, info)` siguen como estaban.
- Con la migración 0369 la siguiente libre es 0370 (`member_profiles.agora_seen_at`, plan 08), a re-verificar con `git fetch` antes de crearla.
- Worktree: sin cambios sin commitear fuera de este documento.

## Self-Check: PASSED

Archivos creados presentes y commits `7af82b858` y `09b67fb45` en el log de la rama.
