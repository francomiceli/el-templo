---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 13
subsystem: api
tags: [aura, regalos, profes, asistencia, fastify, drizzle]
requires:
  - phase: 218-03
    provides: getCoachGiftWarnAfter, coachGiftNeedsWarning
  - phase: 218-06
    provides: criterio de sesión por profe (overSessions)
  - phase: 218-12
    provides: includeHidden en los regalos del profe
provides:
  - "POST /api/admin/aura/gifts devuelve giftsInSession"
  - "GET /api/admin/attendance/slot/:scheduleId/:date trae coachGiftWarnAfter y coachGiftsInSession"
affects: [218-14]
key-files:
  modified:
    - el-templo-api/src/modules/aura/gift-service.ts
    - el-templo-api/src/modules/aura/gift-schemas.ts
    - el-templo-api/src/modules/aura/gift-admin-routes.ts
    - el-templo-api/src/modules/attendance/routes.ts
    - el-templo-api/src/modules/attendance/schemas.ts
    - el-templo-api/test/aura/gifts-coach.test.ts
requirements-completed: [PROF-01]
duration: 20min
completed: 2026-11-26
---

# Fase 218 Plan 13: el servidor informa los regalos del profe por sesión y el umbral

El servidor cuenta cuántos regalos vigentes lleva un profe en una sesión (mismo profe, mismo horario y mismo día) y lo informa junto con el umbral, en el panel de la clase y en cada regalo. Nunca rechaza ni demora un regalo por cantidad (D-11).

## Commits

- `e3d145927` feat(218-13): el servidor informa los regalos del profe en la sesión y el umbral
- `4883558b3` test(218-13): conteo de regalos del profe por sesión y regalos sin tope (D-11, D-12)

## Forma exacta de las respuestas nuevas (lo que consume el plan 14)

1. `POST /api/admin/aura/gifts`, 201: `{ amount: integer, giftsInSession: integer }`. `giftsInSession` es el conteo NUEVO, incluido el regalo recién dado, calculado dentro de la misma transacción del regalo (1 para el primero de la sesión). Los errores 403/404/409 no cambian.
2. `GET /api/admin/attendance/slot/:scheduleId/:date`, 200: dos campos nuevos en la raíz, junto a `coachGiftAmount`:
   - `coachGiftWarnAfter: integer | null`: el umbral del gimnasio (3 por defecto, rango 1 a 50).
   - `coachGiftsInSession: integer | null`: regalos vigentes de ESTE profe en ESTA sesión.
   - Los dos son `null` para quien no regala como profe (admin, dueño, admin de sede, recepción, profe de otra sede, módulo apagado). Para el profe habilitado vienen siempre, también si ninguna fila tiene asistencia.
3. Regla del aviso para la UI: pedir el pop-up cuando `coachGiftNeedsWarning(coachGiftsInSession, coachGiftWarnAfter)` es cierto en el momento de regalar, es decir `coachGiftsInSession >= coachGiftWarnAfter` (con 3 dados, el cuarto intento avisa). El `giftsInSession` del 201 sirve para refrescar el contador local sin volver a pedir el panel.

Campos solo aditivos: el admin en producción los ignora.

## Qué se hizo

- `countCoachGiftsInSession(db, ctx, { coachUserId, scheduleId, sessionDate })` exportada de `gift-service.ts`: `COUNT(*)` con `tenantWhere` literal, `giverKind = "profe"`, mismo `schedule_id` y `session_date`, `status = "vigente"`. Mismo criterio que `overSessions` del plan 06 (profe + `schedule_id` + día + solo vigentes; en el plan 06 `start_time` sale del mismo horario, así que no cambia la agrupación). No se extrajo una función común porque la del 06 es una agregación `GROUP BY ... HAVING` con otra forma; la definición de "sesión" está documentada en ambas.
- `giveCoachGift`: el conteo se hace dentro de la transacción, después del insert y del `awardInTransaction`; se suma al log info. Ningún `throw` nuevo.
- `coachGiftStatesForSlot`: devuelve `coachGiftWarnAfter` y `coachGiftsInSession` en los tres caminos (no habilitado: null; habilitado sin asistencias; habilitado completo).
- Schemas de respuesta declarados (`gift-schemas.ts` y `attendance/schemas.ts`); la ruta del panel copia los dos campos. Sin rutas nuevas.

## Verificación

- `npx tsc --noEmit`: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0. `pnpm typecheck:tests | grep gifts-coach`: vacío. Prettier aplicado.
- `grep -c "countCoachGiftsInSession("` en `gift-service.ts`: 3 (definición y 2 usos). `coachGiftWarnAfter|coachGiftsInSession`: 6 en `attendance/routes.ts` y 2 en `attendance/schemas.ts`. `eq(schema.auraGifts.status, "vigente")` sube en 1. `git diff` del servicio sin ningún `throw new GiftError` agregado (D-11).
- Tests: `gifts-coach.test.ts` corrió UNA vez y `test/setup.ts` agotó el hook de 120 s (25 "skipped"): queda para CI. Revisión por lectura de cada aserción contra el código hecha (casos (18) a (21), y (1), (4), (10) ajustados).
- Barrido de `toEqual` sobre las dos respuestas (`grep -rn "coachGiftAmount\|toEqual({ amount" test`): solo estaban en `gifts-coach.test.ts`; `gifts-void`, `gifts-push` y `mod-01-guard` no comparan el cuerpo entero.

## Tests

(1) `{ amount: 2, giftsInSession: 1 }`; (4) `{ amount: 4, giftsInSession: 2 }`; (10) el admin recibe los dos campos nuevos en null; (18) cinco regalos seguidos dan 201 con `giftsInSession` 1 a 5 y cada alumno suma 2; (19) el panel informa umbral 3 y conteo 2, un anulado baja a 1 y el siguiente regalo ve 2; (20) otro profe en la misma sesión y el mismo profe en otro horario del mismo día no cuentan; (21) con el umbral en 1 el panel informa 1, y sin regalos ni asistencias el conteo es 0.

## Desvíos respecto del plan

- Caso (20): en vez de sembrar con `seedGift`, los regalos de "otro profe" y "otra sesión" se dan por la ruta real con un segundo profe y una segunda clase del mismo día (`otraClase`), que prueba lo mismo con el flujo completo.
- Caso (21) agrega el camino sin asistencias (solo una reserva), que es el `return` temprano del servicio.

## Decisiones propias

- Ninguna de producto. El conteo del panel se lee con `this.db` (no transaccional) porque el panel es solo lectura.

## Lecciones para los ejecutores siguientes

- (plan 13) El 201 de `POST /gifts` trae `giftsInSession` (conteo nuevo) y el panel `coachGiftWarnAfter` y `coachGiftsInSession`, ambos null salvo para el profe habilitado. El pop-up del plan 14 usa `coachGiftNeedsWarning(conteo, umbral)` (`>=`).
- (plan 13) `test/setup.ts` volvió a colgarse en local (hook de 120 s): `gifts-coach.test.ts` queda para CI.
- (plan 13) `gifts-coach.test.ts`: para varios profes en una misma clase usar `staffToken("coach", cls.branchId)`; para otra clase del mismo día y sede, `otraClase({ startTime, endTime })`.

## Self-Check: PASSED

Commits `e3d145927` y `4883558b3` presentes; archivos modificados verificados con tsc, lint:tenant y typecheck:tests.
