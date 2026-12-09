---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 06
subsystem: api
tags: [share, aura, member-routes, tenancy, rate-limit]
requires: ["223-02", "223-03", "223-03b", "223-04"]
provides:
  - "GET /api/members/share/context y POST /api/members/share/events"
  - "Aura por compartir una sola vez por (alumno, tipo, ref), con garantía en la base"
  - "buildPieceShareUrl: link de invitación con utm de la pieza"
affects: [223-07, 223-11, 225, 226, 227]
tech-stack:
  added: []
  patterns:
    - "upsert de la fila en autocommit y luego transacción con SELECT FOR UPDATE + crédito de Aura adentro"
    - "validateRef del registro de tipos antes de escribir nada"
key-files:
  created:
    - el-templo-api/src/modules/share/share-url.ts
    - el-templo-api/src/modules/share/service.ts
    - el-templo-api/src/modules/share/schemas.ts
    - el-templo-api/src/modules/share/routes.ts
    - el-templo-api/test/unit/share-url.test.ts
    - el-templo-api/test/share/_helpers.ts
    - el-templo-api/test/share/context.test.ts
    - el-templo-api/test/share/events.test.ts
  modified:
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/src/app.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
key-decisions:
  - "Dos garantías contra el doble crédito: FOR UPDATE sobre la fila de share_pieces dentro de la transacción del crédito, y el UNIQUE del libro (user, source, reference_type, reference_id = id de la fila) como segunda red; una clave duplicada se traga y devuelve 0"
  - "Marcas de tiempo con CURRENT_TIMESTAMP de la base (no Date de JS) para no depender de la zona de la conexión"
requirements-completed: [SC-4, SC-5, D-15, D-19, D-20, D-21, D-22, D-23, D-30, D-31, D-32]
completed: 2026-12-09
---

# Phase 223 Plan 06: Contexto y eventos de compartir Summary

Dos rutas del alumno: el contexto (todo lo necesario para armar una pieza) y los eventos (presentada, abierta, compartida, a qué app fue). El Aura por compartir se acredita una sola vez por pieza y solo para piezas que el servidor valida como reales y del alumno.

## Contrato para los planes de la app (07 y 11)

Prefijo `/api/members/share`. Las dos rutas exigen token. El alumno y el rol salen siempre del token: no se manda ningún id de persona ni monto (un campo extra del body se descarta).

### `GET /api/members/share/context?kind=<PieceKind>&ref=<entero>`

- `kind` y `ref` van juntos o ninguno (uno solo: 400). `kind` in `invite | week | month | year | achievement`; `ref` entero 0..99999999.
- 200, siempre las seis claves:

```json
{ "eligible": true, "code": "FRANCO-MICELI", "shareUrl": "https://.../invitacion/FRANCO-MICELI?utm_source=app&utm_medium=compartir&utm_campaign=week&utm_content=week-20261130", "instagramHandle": "eltemplomdp", "accessesPerInvitation": 3, "auraOffer": 2 }
```

- `eligible: false` (menor de 18, o rol distinto de alumno): las otras cinco claves en `null`, sin generar código. La app conserva el link de texto de hoy.
- `code`: el código vigente (NOMBRE-APELLIDO, plan 02). `shareUrl`: sin pieza es `/invitacion/<CODIGO>` sin query; con pieza agrega los cuatro `utm_*`. Nunca contiene tienda de apps.
- `instagramHandle`: la cuenta de la sede del alumno, sin arroba, o `null` (sede sin cuenta, sin sede o virtual).
- `accessesPerInvitation`: sesiones gratis del plan Invitación del país de su sede, o `null` (país distinto de AR/ES o sin plan). Nunca un número fijo.
- `auraOffer`: `null` sin pieza, sin monto para ese tipo (la invitación no suma), con `templo-gamification` apagado, o si esa pieza ya se compartió. Si no, el monto (semana +2, mes +2).
- 400 si la pieza no existe: tipo sin validador registrado, o ref que no es del alumno. Hoy solo `invite` (ref 0) está registrado: `week`, `month`, `year` y `achievement` dan 400 hasta que las fases 225-227 registren su validador.

### `POST /api/members/share/events`

- Body: `{ kind, ref, event, target? }` con `event` in `presented | opened | shared | shared_result`. `target` opcional, hasta 100 caracteres, solo `[A-Za-z0-9._:-]`.
- 200 `{ "auraAwarded": <entero> }`: el Aura acreditada en ESTA llamada (0 si no corresponde o ya estaba).
- 403 `No disponible` si no es alumno o es menor de 18 (sin escribir nada). 400 si la pieza no existe o el body no cumple el schema (incluye `target` con caracteres raros).
- `presented`: marca la primera presentación (una vez). `opened`: marca la primera apertura (una vez) y mueve la última. `shared`: cuenta +1, marca la primera vez y acredita el Aura si corresponde. `shared_result`: guarda el canal (`target`) si la fila existe; sin fila no hace nada. `target` en `shared` también se guarda si llega; nunca es requisito para acreditar (D-30).
- Topes: contexto 60/min por IP; eventos 60/min por IP y 30/min por usuario.

## Cómo se garantiza "una sola acreditación"

1. La fila de `share_pieces` se asegura primero (upsert en su propio autocommit, sin deadlocks).
2. Transacción: `SELECT ... FOR UPDATE` de esa fila; `first = first_shared_at IS NULL`; UPDATE de contador y marcas; si `first` y hay monto y el Aura está prendida, `awardInTransaction` (`manual_adjustment`, `reference_type = share_piece`, `reference_id` = id de la fila) en la misma transacción. Dos pedidos a la vez: el segundo espera el candado y ya ve `first_shared_at` puesto.
3. Segunda red: el UNIQUE del libro sobre esa referencia; una clave duplicada se traga y devuelve 0.
4. Cualquier otro error revierte todo (marca incluida).

## Verificación

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`, allowlist sin cambios.
- Prettier limpio en todos los archivos tocados.
- Test unitario `share-url.test.ts` (4 casos): corrido y en verde.
- Tipos de los tests nuevos y del manifiesto con tsconfig acotado (scratchpad `tsconfig.223-06.json`): solo errores previos y ajenos (`src/app.ts`, `sharp`, `per-user-rate-limit`, `test/helpers.ts`).
- Tests de integración escritos, NO corridos (MySQL, los corre CI): `context.test.ts` 12 casos, `events.test.ts` 18 casos.

## Valores finales

- `ENTRADAS_BASELINE`: 650 -> **652** (título del `it`: "las 652 entradas"). Rutas nuevas `tenant-scoped` en `tenant-manifest.ts`.
- Sin migraciones. La próxima libre sigue siendo 0385. Conteos de tenancy sin cambios.

## Deviations from Plan

- **Más casos que los pedidos** (30 `it` contra 24): 7b (diez `shared` a la vez), 8b (pieza real pero de OTRO alumno: tipo `month` falso cuyo validador acepta solo al dueño), 8c (monto extra en el body), 10b (canal opcional), 10c (`shared_result` sin fila), 12 del contexto (segundo gimnasio).
- Los tests de "marca una sola vez" retroceden la marca a ayer antes del segundo evento, porque el `TIMESTAMP` tiene resolución de segundo y sin eso no detectarían un pisado.
- `pnpm typecheck:tests` no se corrió (se queda sin memoria, regla de la fase); se usó tsconfig acotado.
- El criterio `grep -c isMinor service.ts = 1` da 2 (import + uso); la lógica no se reimplementó.
- `AuraService` se construye con `new AuraService(db)` (como El comienzo): su segundo parámetro es otro tipo de logger y no acepta el de Fastify.
- Trailer de commit: `Claude Sonnet 5.5` (el modelo real) en vez de "Fable 5.2".

## Issues / riesgos

- El Aura se acredita aunque el alumno cancele el menú del teléfono (D-25/D-31, aceptado: T-223-27).
- Si el Aura está apagada cuando toca Compartir, la marca queda puesta y encenderla después no acredita retroactivamente (esa pieza ya no es "primera vez").
- Un alumno sin sede asignada recibe `instagramHandle` y `accessesPerInvitation` en `null`.
- Los tipos `week`, `month`, `year` y `achievement` dan 400 hasta que cada fase registre su validador (`registerPieceKind`); los tests usan tipos falsos y los des-registran en `afterEach`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo: las dos rutas están cubiertas por T-223-21 a T-223-26.

## Self-Check: PASSED

Commits `8cfe14b8a`, `ddefe92d7`, `bad2d5ed6` y los archivos listados verificados.
