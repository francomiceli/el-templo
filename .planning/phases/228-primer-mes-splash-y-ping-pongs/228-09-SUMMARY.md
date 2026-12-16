---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 09
subsystem: api-avisos-crons
tags: [avisos, cola, camino, crons, capacidad]
requirements: [REQ-12, REQ-14]
key-files:
  created:
    - el-templo-api/test/camino/camino-prompt.test.ts
    - el-templo-api/test/camino/camino-crons.test.ts
  modified:
    - el-templo-api/src/modules/communications/prompt-service.ts
    - el-templo-api/src/modules/communications/schemas.ts
    - el-templo-api/src/modules/communications/routes.ts
    - el-templo-api/src/jobs/notification-cron.ts
completed: 2026-12-16
---

# Fase 228 Plan 09: ping pongs por la cola de avisos y crons con la marca nueva

`GET /api/communications/me/prompt?camino=2` suma el `kind` `camino_step` (`{ kind, step }`) entre «valoración» y «mejora»: un paso por día en la zona de la sede, cada paso una sola vez, el de número más bajo. Sin `camino=2` (o con rol distinto de alumno) la cola no hace ninguna consulta nueva. Los dos crons (energía matinal y recálculo de segmentos) consideran «ya entró» a quien tiene la marca vieja O la nueva.

BASE del plan: `b7b802499a578a6763a92ef19ba6a770ce7a0918`.

## Commits

- `9a751ba1a` feat(228-09): ping pongs del camino en la cola de avisos
- `505436bee` feat(228-09): crons con la marca del camino nuevo
- `6e98d7216` test(228-09): ping pongs en la cola de avisos
- `a9d9381f7` test(228-09): la cola sigue si falla la lectura del camino

## Qué se hizo

- `prompt-service.ts`: `PromptResult` suma `camino_step`; `resolvePrompt(ctx, userId, { pieces?, camino? })`. El método privado `resolveCaminoStep` (todo dentro de `try/catch (err: unknown)`, ante error `log.warn` y `null`) lee `getCaminoState` (de 228-05, con rol `member`); si `!on` o `card !== "pingpong"` devuelve null; saca la zona de `users.branchId` → `branches.timezone` (con `tenantWhere`, `DEFAULT_TENANT_TIMEZONE` si falta); arma `offered` y `lastOfferDay` desde `camino_steps.offered_at` y `member_profiles.camino2_splash_offered_at`; llama `pickCaminoAutoStep` y estampa `offered_at` con `INSERT ... ON DUPLICATE KEY UPDATE offered_at = COALESCE(offered_at, VALUES(offered_at))` (`tenantValues`). Docblock del orden actualizado.
- `schemas.ts`: `promptQuerySchema.camino` (enum `"2"`, otro valor da 400), `"camino_step"` en el enum de `kind` y `step: integer` en la respuesta.
- `routes.ts`: `Querystring { pieces?; camino? }` y `camino: request.query.camino === "2" && role === "member"` en `opts`.
- `notification-cron.ts`: en los dos filtros, `or(isNotNull(onboardingCompletedAt), isNotNull(camino2EnteredAt))` (import de `or`). Nada más cambió: sin pushes nuevos.

## Verificación (primer plano, de a un archivo, timeout 590 s)

- `tsc --noEmit -p .`: 0 errores. `lint-tenant`: `DISCREPANCIAS: 0`.
- `test/camino/camino-prompt.test.ts`: 20 de 20 (casos 1 a 19 del plan más el 20: la lectura del camino falla y la cola sigue con «mejora», sin 500).
- `test/camino/camino-crons.test.ts`: 3 de 3.
- `test/communications/prompt-endpoint.test.ts` (la cola que ya existía): 16 de 16, sin cambios.
- `test/entrada/contrato-app-vieja.test.ts` (C): 25 de 25. `test/entrada/puertas-de-entrada.test.ts` (A): 24 de 24. `git diff --exit-code b7b802499 -- ` de esos dos archivos: termina en 0.
- Acceptance greps: `isNotNull(s.memberProfiles.camino2EnteredAt)` 2; `"camino_step"` y `camino: { type: "string", enum: ["2"] }` presentes en `schemas.ts`; `request.query.camino === "2"` 1; `resolveRating` / `resolveCaminoStep` / `resolveImprovement` en las líneas 191, 197, 201; grep de ids o fechas fijas en `camino-prompt.test.ts`: 0.

## Mutaciones (de a una, revertidas con `git checkout` del archivo ya commiteado; árbol limpio)

1. Crons con solo la marca vieja: caen (1) y (2) de `camino-crons`; (3) sigue verde (tiene las dos marcas), como corresponde.
2. `lastOfferDay: null` en la llamada a `pickCaminoAutoStep`: caen (5) y (9) de `camino-prompt`.
3. Escalón movido antes de `resolveRating`: cae (11).
4. Estampar el paso por adelantado aunque gane otro aviso: caen (11) y (12).
5. Sacar el `try/catch` (relanzar el error): cae (20).

## Desvíos y decisiones tomadas

- Caso (9) del plan («splash hace 1 h»): se usa «splash hoy» con `haceHoras = 0`. Con 1 h el caso se rompería entre las 00:00 y la 01:00 de la sede (la hora anterior sería de ayer). El caso (6) y (10) usan 26 h, que siempre es otro día.
- (16) modo viejo: se construye con cuestionario viejo hecho, sin marca nueva, y `primer_mes.desde` = hoy con el inicio hace 10 días (antes del corte), así la tarjeta es la vieja.
- (17) otro gimnasio: el gimnasio 2 no tiene el encendido (`on` falso), así que el escalón corta antes; se verifica que no hay filas de `camino_steps` en ninguno de los dos gimnasios.
- (20) agregado a pedido del orquestador (la lectura del camino falla): se simula con `vi.spyOn(getCaminoState)` y se verificó con mutación que el caso cae sin el `try/catch`.
- `pieces=1&camino=2` anduvo sin tocar nada para los casos (hoy es 16-12 y las piezas de compartir no le salen a estos alumnos de prueba).
- `sales-number.ts` sale con un aviso de Prettier: es previo, no se tocó (fuera de alcance).
- La atribución de los commits es la del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.
- Revisado `grep '"improvement"' test`: ningún test afirma la lista exacta de `kind` salvo `KINDS_APP_VIEJA` en C (4 valores, sin `camino_step`), que sigue verde.

## Textos [BORRADOR]

Ninguno: el plan no agrega textos para el alumno.

## Para Franco / el orquestador

- Nada pendiente de Franco. Sin migraciones, sin env vars, sin rutas nuevas.
- Contrato para la app (E4/E5): pedir `GET /api/communications/me/prompt?pieces=1&camino=2`; leer `prompt.kind === "camino_step"` con `prompt.step` (entero 2 a 7, sin `aviso`). La app vieja nunca lo recibe.
- Un paso queda «ofrecido» al devolverse; si la app no llega a mostrarlo, ese paso no vuelve a salir por la cola (sigue disponible desde la tarjeta).

## Self-Check: PASSED
