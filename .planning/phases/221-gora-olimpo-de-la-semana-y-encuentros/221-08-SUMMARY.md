---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 08
subsystem: api
tags: [encuentros, agora, migration, unseen]
requires: ["221-07"]
provides:
  - "member_profiles.agora_seen_at (migración 0370)"
  - "unseenEncuentroIds(db, ctx, viewer, now) y markAgoraSeen(db, ctx, userId, now) en encuentros/agora-seen.ts"
  - "GET /api/members/encuentros/unseen-count y POST /api/members/encuentros/seen"
  - "rules.ts: AGORA_UPCOMING_LIMIT = 30"
key-files:
  created:
    - el-templo-api/src/db/migrations/0370_member_profiles_agora_seen.sql
    - el-templo-api/src/modules/encuentros/agora-seen.ts
    - el-templo-api/test/migrations/0370-member-profiles-agora-seen.test.ts
    - el-templo-api/test/encuentros/agora-seen.test.ts
  modified:
    - el-templo-api/src/db/schema/member-profiles.ts
    - el-templo-api/src/modules/encuentros/member-routes.ts
    - el-templo-api/src/modules/encuentros/schemas.ts
    - el-templo-api/src/modules/encuentros/rules.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
requirements-completed: [COM-07]
completed: 2026-12-01
---

# Fase 221 Plan 08: marca de "visto" de Ágora y encuentros nuevos Summary

El servidor guarda cuándo entró el alumno a Ágora (migración 0370) y dice cuántos encuentros próximos de su país no vio, con la regla de "nuevo" en una sola función.

## Commits

- `6e6fff965` feat(221-08): marca de la última entrada a Ágora (migración 0370)
- `c0c12fb8a` feat(221-08): qué encuentros son nuevos para cada alumno y marca de visto
- (este documento) docs(221-08): resumen del plan

## Migración

Número 0370 verificado libre tras `git fetch origin`: rama hasta 0369, `origin/master` y `origin/staging` hasta 0366 (`ls-tree` de cada una y `git ls-tree HEAD ... | grep 0370` vacío). SQL, una sola sentencia, sin `;` en comentarios:

```sql
ALTER TABLE member_profiles
  ADD COLUMN agora_seen_at TIMESTAMP NULL;
```

Solo columna, sin relleno (NULL = "nunca entró"). Schema: `agoraSeenAt: timestamp("agora_seen_at")`.

## Firmas

```ts
// el-templo-api/src/modules/encuentros/agora-seen.ts
export async function markAgoraSeen(
  db: DbInstance, ctx: TenantContext, userId: number, now: Date = new Date(),
): Promise<void>;
export async function unseenEncuentroIds(
  db: DbInstance, ctx: TenantContext, viewer: MemberViewer | null, now: Date = new Date(),
): Promise<Set<number>>;
```

`DbInstance` = `MySql2Database<typeof schema>` (el tipo de `fastify.db`). `unseenEncuentroIds` hace como máximo 4 consultas (perfil, candidatos con el grupo, inscripciones, reservas) sin importar cuántos encuentros haya. Regla: activo, del país de quien mira, `encuentro_date >= ayer`, `created_at >= agora_seen_at` (sin marca: todos), con `limit` 30; en JS se sacan los que ya empezaron y los que no puede anotarse (`canJoin`); después los que tienen inscripción viva (`asiste`/`espera`) y los reservables con reserva viva (los cuatro estados de `viewerBookingsByDate`) en ese horario y fecha.

## Rutas (ambas antes de `/:id`, `tenant-scoped`)

- `GET /api/members/encuentros/unseen-count`, respuesta `strictObject({ count })`. Ejemplo real (caso 1 del test, alumno que nunca entró con 2 próximos): `{"count":2}`. Del equipo: `{"count":0}`.
- `POST /api/members/encuentros/seen`, sin cuerpo, responde 204 con cuerpo vacío (`res.body === ""`, comprobado en el test). Con tope `RATE_LIMITS.encuentroAttend` y por usuario `encuentroAttendPerUser` (clave `"encuentro-seen"`). Del equipo: 204 y no escribe nada.

El `userId` sale solo del token; ninguna de las dos acepta id ni cuerpo; no hay nombres ni fotos.

## Manifiesto ISO-01

`ENTRADAS_BASELINE` 625 a **627** (título del `it` y línea de historia actualizados). Las dos entradas se sumaron en el mismo commit que las rutas.

## Resultados exactos

| Comando | Resultado |
|---|---|
| `grep -nE '^\s*--.*;'` sobre el `.sql` | sin líneas |
| no-comentarios con `update/insert/drop/delete` | 0 |
| `tsc --noEmit -p el-templo-api/tsconfig.json` (tras cada tarea) | 0 errores |
| `pnpm --dir el-templo-api lint:tenant` | `DISCREPANCIAS: 0` (320 cubiertas por exenciones) |
| `tsc -p tsconfig.test-check.json` | terminó (salida 2), 639 líneas = igual que la línea de base, 0 líneas de `agora-seen`, `0370`, `iso-01`, `tenant-manifest` |
| prettier `--check` sobre `encuentros/*.ts` y los 3 tests tocados | limpio |
| `test/migrations/0370-member-profiles-agora-seen.test.ts` | 3 de 3, 173 s (la primera corrida rearmó la plantilla) |
| `test/encuentros/agora-seen.test.ts` | 25 de 25, 47 s (y 43 s tras restaurar las mutaciones) |
| `test/tenancy/iso-01-manifiesto.test.ts` | 13 de 13, 34 s |

El test de `agora-seen` no se escribió estrictamente antes que la implementación (se escribió la implementación y después el test); la honestidad de cada caso se comprobó con las mutaciones de abajo.

## Mutaciones (copia en el scratchpad y `cmp` tras restaurar: RESTORED)

Las tres en UNA corrida sobre `agora-seen.ts`: (a) sin el `continue` de `enrolledIds`, (b) `gte` por `gt` en la comparación con la marca, (c) sin `eq(schema.encuentros.country, viewer.country)`.

Resultado: 6 fallados de 25, los tres MORDIERON: (a) rompió (6a) y (6b) (`asiste` y `espera`); (b) rompió (9b) (el del mismo segundo; ningún otro caso depende del `>=`); (c) rompió (2a) y (2b) (los dos sentidos del país) y, junto con (a), el caso mixto (13). Restaurado y vuelto a correr: 25 de 25.

## Tests nuevos (25 en `agora-seen`)

Nunca entró (`{count: 2}`), país en los dos sentidos (AR a ES y ES a AR con "Acepto"), "otro lugar" sin sede cuenta, cancelado, ya empezó, solo-activos para inactivo, `asiste`, `espera`, `baja` sí cuenta, reservable con reserva en los cuatro estados, reservable con reserva de otra fecha / otro horario / cancelada sí cuenta, reserva de OTRO alumno, caso mixto con ids exactos, sin quien mira / sin país, `POST /seen` 204 y conteo 0, publicación posterior vuelve a prender, recorte al segundo, `>=` (DP-13), perfil inexistente se crea y se pisa, no pisa `communityVisible`/`communityConsent`, otro alumno no cambia, equipo (0 y tabla `member_profiles` idéntica antes y después), 401 sin token, otro gimnasio. Sin caso de "alumno sin sede" (`users.branch_id` es NOT NULL): la regla sin país se cubre con una llamada directa con un `MemberViewer` armado a mano (`country: null`), sin tocar la base.

## Desviaciones

Ninguna de fondo. Notas:

1. `markAgoraSeen` y `unseenEncuentroIds` reciben `DbInstance` (`MySql2Database<typeof schema>`) y no `DbOrTx`: el `insert` con `onDuplicateKeyUpdate` no necesita transacción y así el tipo coincide con `fastify.db`.
2. Los tests que comparan `created_at` con la marca siembran `createdAt` explícito (un `Date` de JS en las dos puntas), para no depender de la zona de la MySQL local.
3. Límite de 30 aplicado antes de los filtros de JS (tal cual el plan): con más de 30 candidatos y muchos ya empezados o inalcanzables, el conteo podría quedar corto. Hoy hay uno o dos encuentros por mes; queda anotado para el plan 11 si decide reordenar.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: las dos rutas ya estaban en el modelo de amenazas del plan (T-221-34 a T-221-39). T-221-34, 35, 36 y 39 mitigados con casos y mutaciones; T-221-38 con el tope por IP y por usuario.

## Para el orquestador

- `unseenEncuentroIds(db, ctx, viewer, now)` es la única fuente de "nuevo": el plan 11 la usa para `isNew` y `unseenCount` de `/upcoming`.
- Siguiente número de ruta del manifiesto: `ENTRADAS_BASELINE` está en 627; el plan 09 suma `GET /past` (628).
- `git diff --stat` del plan no incluye `queries.ts` ni `member-read-service.ts`.
- Los rojos previos (`gifts-push`, `gift-eligibility`, `level-display`) no se tocaron ni se corrieron.
- Worktree: sin cambios sin commitear fuera de este documento.

## Self-Check: PASSED

Commits `6e6fff965` y `c0c12fb8a` presentes en el log de la rama; los archivos listados existen.
