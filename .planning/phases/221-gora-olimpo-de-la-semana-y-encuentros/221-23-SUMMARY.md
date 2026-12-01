---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 23
subsystem: api
tags: [encuentros, permissions, country, olimpo, notifications, review-fix]
requires: ["221-22"]
provides:
  - "visibleToScope(row, { enforced, country, isOwner }): el admin que no es dueño queda limitado a su país"
  - "updateEncuentro, cancelEncuentro y addDates reciben el alcance (CountryScope) y dan 404 si quien pide no ve el encuentro"
  - "runOlimpoWeeklyNotice avisa solo a quien respondió el pop-up de la comunidad"
key-files:
  modified:
    - el-templo-api/src/modules/encuentros/admin-service.ts
    - el-templo-api/src/modules/encuentros/admin-routes.ts
    - el-templo-api/src/modules/aura/olimpo-push.ts
    - el-templo-api/test/encuentros/admin-create.test.ts
    - el-templo-api/test/encuentros/admin-edit.test.ts
    - el-templo-api/test/aura/olimpo-push.test.ts
requirements-completed: [COM-05, COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 23: arreglos de la revisión independiente (CR-01 y WR-01) Summary

Un `admin` que no es dueño ya no ve ni toca encuentros de otro país (404 en lista, detalle, anotados, edición, cancelación y sumar fechas), y el aviso del lunes del Olimpo solo le llega a quien ya respondió el pop-up de la comunidad.

## Commits

- `6c8937804` fix(221-23): el admin que no es dueño solo ve y edita encuentros de su país
- `29d7f4a0f` fix(221-23): el aviso del lunes solo llega a quien respondió el pop-up de la comunidad
- (este documento) docs(221-23): resumen del plan

## Qué se hizo

### Tarea 1 (CR-01)

- `admin-service.ts`, `visibleToScope(row, scope)` suma `isOwner` y sigue este orden: dueño ve todo; `enforced === null` (rol `admin`) ve solo su país y sin país no ve nada; `enforced.length === 0` no ve nada (guarda del plan 07, intacta); lugar en una de sus sedes ve; si no, solo su país. El helper privado `canSee` pasa `isOwner: scope.isOwner` (mismo origen que el actor de `createGroup`, que usa `request.scope.isOwner`). El `?country=` del dueño no entra en la regla: para el dueño `isOwner` ya es verdadero.
- `updateEncuentro(ctx, scope, id, body)`, `cancelEncuentro(ctx, scope, id)` y `addDates(ctx, scope, id, dates, userId)`: después de cargar el encuentro, `!loaded || !this.canSee(...)` lanza el mismo `NotFoundError("No encontramos ese encuentro.")` que el detalle (nunca 403). En `updateEncuentro` el control va dentro de la transacción, antes de cualquier escritura; en `cancelEncuentro` antes del CAS y de los avisos; en `addDates` antes de validar fechas.
- `admin-routes.ts`: las tres rutas de escritura pasan `request.scope`. Los únicos llamadores de las tres funciones en `src/` y `test/` son esas rutas (verificado con `grep`).
- `resolveEncuentroCountry` (plan 05) y la guarda del `admin_sede` sin sedes (plan 07) no se tocaron.

### Tarea 2 (WR-01)

- `olimpo-push.ts`: función nueva `usersWhoAnsweredPopup(db, ctx, userIds)`, UNA consulta con `tenantWhere(schema.memberProfiles, ctx)`, `inArray(userId, ids)` e `isNotNull(communityConsentVersion)`. `runOlimpoWeeklyNotice` la llama una vez por zona sobre los destinatarios ya filtrados por zona y se queda con los que respondieron. Va antes del reclamo de la semana, igual que el cálculo anterior. `olimpoMemberRows`, `olimpo-service.ts`, `olimpo-routes.ts` y `olimpoCountryEntries` no cambian: el puesto de cada destinatario sigue saliendo de la lista completa (quien no respondió ocupa su puesto, solo que no recibe el aviso).
- Sin fila nueva de `tenant-safe`: la consulta lleva su `tenantWhere` literal.

## Resultado exacto de cada comando

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p el-templo-api/tsconfig.json` (tras cada tarea y al final) | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` (tras cada tarea y al final) | `DISCREPANCIAS: 0` (320 accesos cubiertos por exenciones, igual que antes) |
| `tsc -p tsconfig.test-check.json` (8 GB, `timeout 500`, dos veces) | terminó (salida 2), 639 líneas, 263 con `error TS` = línea de base; 0 líneas de `admin-create`, `admin-edit` y `olimpo-push` |
| `prettier --check` de los 6 archivos tocados | limpio |
| `test/encuentros/admin-edit.test.ts` | 29 de 29 (23 de antes + 6 nuevos), 77 s |
| `test/encuentros/admin-create.test.ts` | 46 de 46 (44 de antes + 2 nuevos), 138 s |
| `test/aura/olimpo-push.test.ts` | 23 de 23 (21 de antes + 2 nuevos), 64 s |
| `test/tenancy/iso-01-manifiesto.test.ts` | 13 de 13, 36 s. `ENTRADAS_BASELINE = 629`, sin cambios |

Ninguna corrida pasó a segundo plano; una a la vez. Sin migración y sin ruta nueva.

## Tests nuevos

`admin-edit.test.ts` (6, un `describe` "Fase 221 CR-01"), todos con un admin de Argentina (`createStaffUser` rol `admin`, sede de Argentina) contra un encuentro de España con un alumno de España anotado (`seedEncuentro` con `country: "ES"`; los ids salen de las fábricas):

1. Detalle 404 (el cuerpo no trae el título) y anotados 404 sin ninguna aparición de "Alumno" (el apellido sembrado). Control en el mismo caso: el dueño ve el detalle (incluso con `?country=AR`) y los anotados con apellido.
2. `PATCH` 404, el título no cambió, ningún aviso `encuentro_cambio`. Control: el dueño sí edita.
3. Cancelar 404, el encuentro sigue activo, cero avisos `encuentro_cancelado`. Control: el dueño cancela y llega 1 aviso.
4. Sumar fechas 404 y el grupo sigue con 1 fecha. Control: el dueño suma y quedan 2.
5. El mismo admin sobre un encuentro de Argentina puede todo: detalle, anotados con apellido, editar, sumar fechas y cancelar.
6. Un admin sin país (se le pone `users.country = NULL` después de comprobar que con su país sí lo ve): detalle, anotados, editar, cancelar y sumar fechas dan 404 aun sobre un encuentro de Argentina, y nada cambió.

`admin-create.test.ts` (2): `(h5)` lista del admin de Argentina con encuentros de Argentina, de España y "otro lugar" de España: solo trae el de Argentina y el cuerpo no contiene "Lista de España"; el dueño ve los tres (con y sin `?country=AR`). `(h6)` un admin sin país ve la lista vacía (control previo: con su país ve 1).

`olimpo-push.test.ts` (2):

1. Un alumno de Argentina con plan, 999 de Aura y SIN perfil (nunca respondió): `getBoard(... periodo: "pasada")` lo muestra primero con 999 y su nombre (figura en el Olimpo), pero no recibe aviso ni bandeja; el otro (30 de Aura, con "Acepto") es el único avisado y lee "puesto 2".
2. Ese mismo alumno responde "Acepto" (perfil con versión vigente), se libera la clave de la semana y se vuelve a correr: recibe exactamente un aviso, "puesto 1" y "con 999 de Aura".

Los 21 casos que ya había siguen sin cambios: todos siembran a sus destinatarios con `ACEPTO` (que incluye la versión vigente) por defecto, así que no hizo falta ajustar ninguno.

## Mutaciones (copia al scratchpad antes; restauración comprobada con `cmp` tras cada una)

| # | Mutación | Resultado |
|---|---|---|
| (a) | `visibleToScope`: con `enforced === null` devolver `true` | MORDIÓ. `admin-edit`: 5 rojos de 29 (detalle y anotados, editar, cancelar, sumar fechas, admin sin país). `admin-create`: 2 rojos de 46, `(h5)` y `(h6)` (lista). Restaurada (RESTORED_A) |
| (b) | quitar el control de `cancelEncuentro` | MORDIÓ: 2 rojos de 29, el caso de cancelar y el del admin sin país. Restaurada (RESTORED_B) |
| (c) | quitar el control de `updateEncuentro` | MORDIÓ: 2 rojos de 29, el de editar y el del admin sin país. Restaurada (RESTORED_C) |
| (d) | quitar el control de `addDates` | MORDIÓ: 2 rojos de 29, el de sumar fechas y el del admin sin país. Restaurada (RESTORED_D) |
| (e) | `olimpo-push.ts`: `recipients = inZone` (sin la condición nueva) | MORDIÓ: 2 rojos de 23, los dos casos WR-01 (el primero porque el que nunca respondió recibe el aviso; el segundo porque recibe dos). Restaurada (RESTORED_E) |

Cada mutación se corrió sola. Las copias están en el scratchpad de la sesión (`admin-service.ts.bak`, `olimpo-push.ts.bak`).

## Desviaciones

1. **Menor.** El plan habla del "origen de es dueño y país de quien pide que ya usa `createGroup`". `createGroup` recibe un objeto `actor { country, isOwner }` armado en la ruta desde `request.scope`; las tres escrituras reciben en cambio el `CountryScope` completo (como ya hacen `list`, `getDetail` y `listAdminAttendees`) y `canSee` lo reduce a `{ enforced, country, isOwner }`. Mismo origen (`request.scope.isOwner` y `request.scope.country`), una sola puerta (`canSee`) para las siete operaciones.
2. **Menor.** El test del "admin sin país" quita el país a mano con un `UPDATE users SET country = NULL` (el helper `createStaffUser` lo deduce de la sede para el rol `admin`). Es el estado de datos corruptos que el hook ya registra con `request.log.error` y deja `scope.country = null`.
3. Un caso extra más que el plan: el control del `?country=AR` del dueño (filtro de pantalla, no permiso) en detalle y lista.

Ningún test existente se tuvo que ajustar.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas ni superficie nuevas. Se cierra CR-01 (lectura de datos personales y escritura entre países) y WR-01 (aviso a quien no tiene Ágora).

## Para el orquestador

- Firmas nuevas: `visibleToScope(row, { enforced, country, isOwner })`; `updateEncuentro(ctx, scope, id, body, now?)`, `cancelEncuentro(ctx, scope, id, now?)`, `addDates(ctx, scope, id, dates, userId, now?)`. Único llamador: `admin-routes.ts`.
- Línea para "Lecciones de la fase 221": "Plan 23: un `admin` que no es dueño solo ve y toca encuentros de su país (404, nunca 403; sin país no ve nada); el dueño ve todo con `isOwner` (su `?country=` es filtro, no permiso); el aviso del lunes va solo a quien tiene `community_consent_version` no nulo (consulta `usersWhoAnsweredPopup` en `olimpo-push.ts`, una por zona). `ENTRADAS_BASELINE` sigue en 629."
- Efecto para el plan 13 (admin): ningún cambio de contrato. El admin que no es dueño recibirá 404 en lugar de datos si pega a un id de otro país; la pantalla ya filtra por la lista que trae la API.
- Lo que la revisión deja para otros planes (WR-02 a WR-06 e IN-01 a IN-10) NO se tocó.
- Rojos previos (`gifts-push` 7 casos, `gift-eligibility` 1 caso) no se corrieron ni se tocaron.
- Worktree: sin cambios sin commitear fuera de este documento. No se tocaron `ROADMAP.md`, `STATE.md`, `el-templo-app/`, `el-templo-admin/`, migraciones ni `/home/franco/projects/el-templo`.

## Para el UAT

- Un administrador (no dueño) de Argentina, en el panel de encuentros: no ve en el calendario los encuentros de España, y si alguien le pasa el enlace de uno de España le dice "No encontramos ese encuentro" (no puede ver quiénes se anotaron, ni editarlo, ni cancelarlo, ni sumarle fechas). El dueño sigue viendo y haciendo todo en los dos países. Un administrador de sede sigue viendo los encuentros de su país y, sin sedes asignadas, ninguno.
- El aviso del lunes ("Llegaste al Olimpo") ahora solo le llega a quien ya respondió el pop-up de la comunidad. Mientras los alumnos no actualicen la app y lo respondan, en las primeras semanas lo va a recibir poca gente. Esas personas siguen figurando en la tabla del Olimpo y ocupando su puesto, solo que no reciben el aviso. Al responder el pop-up, desde el lunes siguiente lo reciben.

## Self-Check: PASSED

- Commits `6c8937804` y `29d7f4a0f` presentes en `feat/comunidad-2`.
- Los seis archivos listados tienen los cambios descritos; `git status --short` sin cambios pendientes míos antes de este documento.
- Las cinco mutaciones restauradas con `cmp` idéntico.
