---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 11
subsystem: api
tags: [encuentros, agora, upcoming, batch]
requires: ["221-10"]
provides:
  - "EncuentrosMemberReadService.listUpcoming(ctx, userId, now)"
  - "GET /api/members/encuentros/upcoming"
  - "schemas.ts: memberUpcomingSchema, UpcomingEncuentroItem, UpcomingEncuentros"
key-files:
  created:
    - el-templo-api/test/encuentros/agora-upcoming.test.ts
  modified:
    - el-templo-api/src/modules/encuentros/member-read-service.ts
    - el-templo-api/src/modules/encuentros/member-routes.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 11: lista de próximos encuentros del país Summary

`GET /api/members/encuentros/upcoming` devuelve todos los próximos del país del alumno (de cualquier sede), cada fecha como un elemento con el mismo `MemberEncuentro` que `GET /:id`, si es nuevo y el conteo del punto. Arma con el código del plan 10: el pedido hace 20 consultas con 2 encuentros y 20 con 6.

## Commits

- `12a11dade` feat(221-11): lista de próximos encuentros del país para Ágora
- (este documento) docs(221-11): resumen del plan

## Qué se hizo

- `listUpcoming(ctx, userId, now)`: `loadViewer`; sin alumno o sin país, `{ items: [], unseenCount: 0 }`. Si no: `upcomingPairs(ctx, viewer, now, AGORA_UPCOMING_LIMIT)` (30; pide 60 candidatos), después `loadViewContext` y `unseenEncuentroIds` en paralelo, `assembleView` por par, `isNew = unseen.has(id)` y `unseenCount = unseen.size`. Sin pares, solo calcula el conteo.
- `schemas.ts`: `memberUpcomingSchema` (`strictObject` con `items[{ encuentro: memberEncuentroResponse, isNew }]` y `unseenCount`); `memberEncuentroProperties` no cambió. Tipos `UpcomingEncuentroItem` y `UpcomingEncuentros`.
- `member-routes.ts`: `GET /upcoming` antes de `/:id`, `assertTenant(request.scope, "encuentros.member.upcoming")`, `RATE_LIMITS.attendees` por IP y `attendeesPerUser` con clave `"encuentro-upcoming"`. El `userId` sale del token.
- Manifiesto: `"GET /api/members/encuentros/upcoming": { categoria: "tenant-scoped" }`, `ENTRADAS_BASELINE` 628 a **629**, título del `it` y línea de historia, en el MISMO commit que la ruta.

## Forma de la respuesta (ejemplo real, capturado del servidor con un alumno anotado en el primer encuentro)

```json
{"items":[{"encuentro":{"id":1,"groupId":1,"groupSize":1,"title":"Asado 2","description":"Un encuentro sembrado por los tests.","whatToBring":null,"cover":{"kind":"dibujo","key":null,"url":null},"date":"2026-12-03","startTime":"21:00","arrivalTime":null,"timezone":"America/Argentina/Buenos_Aires","place":{"branchId":4,"name":"Alberti","address":"Alberti 2024","previousName":null},"mode":"asisto","scheduleId":null,"auraAmount":1,"whoCanJoin":"activos","capacity":null,"goingCount":3,"waitlistCount":0,"status":"activo","started":false,"change":null,"viewer":{"state":"asiste","waitlistPosition":null,"eligible":true,"auraEarned":0,"visible":true,"canSeeList":true,"listReason":"ok"},"faces":[{"firstName":"Enc1","lastInitial":"A","photoUrl":null,"photoId":null,"isMe":true},{"firstName":"Enc3","lastInitial":"A","photoUrl":null,"photoId":null,"isMe":false}],"listAvailable":true,"otherDates":[]},"isNew":false}],"unseenCount":1}
```

Cada elemento: solo `encuentro` e `isNew`. `encuentro` = `MemberEncuentro` completo (id, groupId, groupSize, title, description, whatToBring, cover{kind,key,url}, date, startTime, arrivalTime, timezone, place{branchId,name,address,previousName}, mode, scheduleId, auraAmount, whoCanJoin, capacity, goingCount, waitlistCount, status, started, change, viewer{state,waitlistPosition,eligible,auraEarned,visible,canSeeList,listReason}, faces[{firstName,lastInitial,photoUrl,photoId,isMe}], listAvailable, otherDates[]). Raíz: `{ items, unseenCount }`. Del equipo: `{"items":[],"unseenCount":0}`. En el ejemplo `unseenCount` vale 1: el alumno está anotado en este encuentro (por eso `isNew` es false) y el otro, omitido acá, es nuevo.

## Consultas por pedido (DP-18)

El espía `vi.spyOn(app.db, "select")` SÍ se pudo instalar (la propiedad admite espía). Medido con el pedido ya "calentado" (caché de módulos y de corte de consentimiento), con quien mira anotado en uno de los encuentros de cada medida (para que corra la lectura de Aura):

| Encuentros "Asisto" con anotados (uno oculto) | `db.select` | `pool.query` (medida extra, sondeo descartable) |
|---|---|---|
| 2 | **20** | 20 |
| 6 | **20** | 20 |

La cantidad de consultas del pedido entero (autenticación y alcance de país incluidos) es 20 y no depende de cuántos encuentros haya. Con la mutación (b), 2 encuentros hacen 23 y 6 hacen 35.

## Resultados exactos

| Comando | Resultado |
|---|---|
| `test/encuentros/agora-upcoming.test.ts` RED (antes de implementar) | 17 fallados, 1 pasado (el 401) |
| `test/encuentros/agora-upcoming.test.ts` GREEN | 18 de 18, 53 s (después de restaurar las mutaciones: 18 de 18, 50 s) |
| `test/tenancy/iso-01-manifiesto.test.ts` | 13 de 13, 38 s |
| `tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| `tsc -p tsconfig.test-check.json` | terminó (salida 2), 639 líneas y 263 `error TS` = línea de base, 0 líneas de `agora-upcoming`, `iso-01` y `tenant-manifest` |
| prettier `--check` de `encuentros/*.ts` y los tres tests tocados | limpio |
| `ENTRADAS_BASELINE` | **629** |

## Mutaciones (copia al scratchpad y `cmp` tras restaurar: RESTORED; `attendees.ts` queda igual a HEAD)

Las tres en UNA corrida de `agora-upcoming.test.ts`:

| # | Mutación | Resultado |
|---|---|---|
| a | `shownGoers`: sin el filtro `isGoerShown` | MORDIÓ: rompió (9a) (el oculto aparecía en `faces`: `['Enc48','Enc49']` en vez de `['Enc48']`) |
| b | `loadViewContext`: `getViewerCommunityState` una vez por cada par | MORDIÓ: rompió (10) (`expected 35 to be 23`) |
| c | `listUpcoming`: `isNew: false` siempre | MORDIÓ: rompió (8a) y (8b) |

4 fallados de 18, solo esos. Restaurado y vuelto a correr: 18 de 18.

## Tests nuevos (18)

(1) orden por fecha, hora e id con dos sedes y desorden de siembra; (2a)/(2b) país en los dos sentidos; (3a) empezado; (3b) cancelado (afuera, con inscripción `asiste` sí, con `baja` no); (4) "solo activos" y abierto a todos; (5) tres fechas, tres elementos con `groupSize` 3; (6a) equipo, (6b) 401, (6c) otro gimnasio; (7) claves exactas `encuentro`/`isNew` y `toEqual` contra `GET /:id` para un "Asisto" con anotados, uno vacío con varias fechas y un reservable con reservas, comprobando que las caras no están vacías; (8a) nunca entró, con `unseenCount` igual a `GET /unseen-count`; (8b) `POST /seen` y un encuentro publicado después; (9a) oculto fuera de las caras con `goingCount` 3; (9b) quien mira oculto; (9c) anotado de España; (9d) claves de persona; (10) consultas con 2 y con 6. Sin caso de "alumno sin sede" (`users.branch_id` es NOT NULL); la regla sin país vive en el unitario del plan 05.

## Desviaciones

1. **[Plan 11, comportamiento] "Ninguna clave de `FORBIDDEN_KEYS` en ningún nivel".** `MemberEncuentro` lleva legítimamente `place.branchId` y `cover.kind`, que están en esa lista. El test revisa en TODA la respuesta las claves que identifican a una persona (`lastName`, `phone`, `email`, `userId`, `memberId`, `role`, `source`, `isStaff`, `dateOfBirth`) y en las `faces` la lista completa más `kind`, `branchId` y `aura`. Resolución conservadora: no se quita nada del contrato, solo se acota dónde se busca cada clave.
2. **Quien mira anotado en las dos medidas del caso (10).** Si en una medida no hay inscripción `asiste` no corre `auraAwardedForReferences` y las cantidades difieren sin que haya N+1. Se anotó al alumno en un encuentro de cada medida.
3. `unseenCount` sale de `unseenEncuentroIds` (tope 30 antes de filtrar en JS) y no se recorta a los elementos de la lista; con menos de 30 encuentros coinciden.

Nota del plan 08 retomada: el recorte a 30 candidatos antes de los filtros de JS se amplió para la lista (`upcomingPairs` pide `max(40, limit * 2)` = 60 con límite 30); `unseenEncuentroIds` sigue con su tope propio de 30. Hoy hay uno o dos encuentros por mes.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-221-41 (mismos filtros que `getNext` por `upcomingPairs`, casos por cada exclusión), T-221-42 (consultas constantes, mutación b), T-221-44 (tope por IP y por usuario) y T-221-86 (casos de oculto, de quien mira oculto y de otro país, mutación a) mitigados.

## Para el orquestador

- Para el plan 14 (tipos de la app): forma de arriba. `UpcomingEncuentrosResponse = { items: Array<{ encuentro: MemberEncuentro; isNew: boolean }>; unseenCount: number }`.
- `ENTRADAS_BASELINE` final: **629** (624 + 04: 1, 08: 2, 09: 1, 11: 1).
- `git diff --stat` del plan: `member-read-service.ts`, `member-routes.ts`, `schemas.ts`, el manifiesto y su test y el test nuevo. Sin `src/db/`, `signup-service.ts`, `push.ts`, `admin-service.ts`, `scheduling/`, `el-templo-app/` ni `el-templo-admin/`.
- Los rojos previos (`gifts-push`, `gift-eligibility`, `level-display`) no se tocaron ni se corrieron.
- Worktree: sin cambios sin commitear fuera de este documento. El sondeo descartable de consultas y de ejemplo se borró.

## Self-Check: PASSED

Commit `12a11dade` presente en el log de la rama; `agora-upcoming.test.ts` existe; `listUpcoming` y la ruta `/upcoming` existen.
