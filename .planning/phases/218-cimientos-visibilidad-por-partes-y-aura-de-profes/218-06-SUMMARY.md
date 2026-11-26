---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 06
subsystem: api
tags: [aura, regalos, profes, gerencia, fastify, drizzle]
requires:
  - phase: 218-03
    provides: getCoachGiftWarnAfter, coachSessionOverWarn
provides:
  - "GET /api/admin/aura/gifts/by-coach con warnAfter y overSessions por profe"
affects: [218-15]
key-files:
  modified:
    - el-templo-api/src/modules/aura/gift-admin-queries.ts
    - el-templo-api/src/modules/aura/gift-schemas.ts
    - el-templo-api/src/modules/aura/gift-admin-routes.ts
    - el-templo-api/test/aura/gifts-by-coach.test.ts
requirements-completed: [PROF-02]
duration: 25min
completed: 2026-11-26
---

# Fase 218 Plan 06: marca de gerencia en el conteo de regalos por profe

La consulta por profe y semana ahora devuelve, para cada profe, las sesiones (mismo profe, mismo horario y mismo día) donde dio MÁS regalos vigentes que el umbral del gimnasio, y el umbral vigente.

## Commits

- `506a16ed0` feat(218-06): giftsByCoach trae el umbral y las sesiones que lo pasaron (consulta, schema y ruta)
- `e14bd67f8` feat(218-06): gerencia ve las sesiones donde un profe pasó el umbral de regalos (tests)

## Qué se hizo

- `giftsByCoach` recibe `warnAfter`, hace una segunda agregación `GROUP BY giver, schedule, session_date, start_time` con `HAVING COUNT(*) > warnAfter`, y filtra otra vez en TypeScript con `coachSessionOverWarn` (fuente de verdad). `tenantWhere` literal en el `.where` y en el `leftJoin` de `schedules`. Solo regalos de profe, vigentes y con `schedule_id` no nulo, mismo rango de semana y mismo filtro de sede que la consulta principal.
- Schema de respuesta: `warnAfter` y `overSessions` declarados (con `additionalProperties: false` en cada nivel).
- Ruta: lee `getCoachGiftWarnAfter(fastify.db, ctx, request.log)` y lo pasa. Sin rutas nuevas, sin push ni mails. `SETTINGS_READ_ROLES` sin cambios.

## Forma exacta de la respuesta nueva

```json
{
  "weekStart": "YYYY-MM-DD", "weekEnd": "YYYY-MM-DD",
  "warnAfter": 3,
  "total": 4,
  "coaches": [
    { "userId": 1, "name": "…", "gifts": 4,
      "overSessions": [ { "sessionDate": "YYYY-MM-DD", "startTime": "18:00", "gifts": 4 } ] }
  ]
}
```

`overSessions` siempre está (vacío si no pasó el umbral), ordenado por `sessionDate` y luego `startTime`. `startTime` puede ser `null` si el horario se borró. Un regalo sin `schedule_id` no entra en la marca.

## Verificación

- `tsc --noEmit`: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0. `pnpm typecheck:tests | grep` de los archivos tocados: vacío.
- Criterios: `tenantWhere(schema.schedules, ctx)` 2 apariciones (1 nueva), `COUNT(*) > ` 1, `overSessions|warnAfter` en el schema 4, `getCoachGiftWarnAfter` en la ruta 4, casos `(12)` a `(17)` 6, `overSessions` en el test 16, `COACH_GIFT_WARN_SETTING_KEY` 2.
- Test de integración `test/aura/gifts-by-coach.test.ts`: corrió UNA vez en local y pasó, 17 de 17 (170 s). Esta vez `test/setup.ts` no se colgó.
- Barrido de aserciones exactas: los únicos `toEqual` sobre el cuerpo ampliado estaban en los casos (1) y (2) de este mismo archivo, ya ajustados con `overSessions: []`; los (9) y (3) comparan `coaches` con `[]` (siguen valiendo). Fuera de este archivo, `gifts/by-coach` solo aparece en `test/tenant-manifest.ts` e `iso-01-manifiesto.test.ts` (manifiesto de rutas, sin cuerpo de respuesta), en `useAuraGiftsApi.ts` y en `RegalosPorProfeCard.vue` del admin (campos nuevos son aditivos; la pantalla es del plan 15).

## Casos de test nuevos

(12) 4 en una sesión marca con hora y cantidad, y un profe con tres sesiones pasadas sale ordenado por día y hora; (13) 3 repartidos, 3 justos y 3+3 el mismo día en dos horarios no marcan (6 en la semana, ninguna sesión pasa); (14) un anulado baja 4 a 3 (no marca) y 5 con uno anulado marca con 4, no con 5; (15) umbral 2 vía `setCoachGiftWarnAfter`; (16) el admin_sede no ve la sede ajena (control: el admin del gimnasio sí); (17) el gimnasio 2 no ve la marca y su `warnAfter` sigue en 3 aunque el gimnasio 1 lo cambie. El `afterEach` del archivo ahora borra las dos claves de `tenant_settings`.

## Desvíos respecto del plan

Ninguno de fondo. Los casos (12), (13) y (14) son un poco más fuertes que lo pedido (ordenamiento, 3+3 en dos horarios, 5 con uno anulado) para cubrir mutaciones del agrupamiento y del filtro de estado. El caso (15) escribe el umbral con `setCoachGiftWarnAfter` (la función de escritura de la 218-03) en vez de `tenantValues` o `PUT`; la limpieza usa la clave igual.

## Decisiones propias

- Se marca solo con `schedule_id` no nulo (un regalo sin horario no se puede agrupar por sesión).
- La clave de la sesión incluye `schedule_id` y `start_time`: dos horarios distintos a la misma hora del mismo día serían dos sesiones.

## Lecciones para los ejecutores siguientes

- (plan 06) `GET /gifts/by-coach` responde SIEMPRE `warnAfter` en la raíz y `overSessions` en cada profe; todo `toEqual` sobre una fila de `coaches` lleva `overSessions`. El plan 15 (UI) usa esos dos campos tal cual.
- (plan 06) El `afterEach` de `gifts-by-coach.test.ts` limpia `aura.gift_coach_amount` y `aura.gift_coach_warn_after`; cualquier caso nuevo que escriba el umbral queda cubierto.
- (plan 06) `test/setup.ts` no se colgó en esta corrida: vale intentar el test de integración una vez por plan.

## Self-Check: PASSED

Commits `506a16ed0` y `e14bd67f8` existen; los cuatro archivos modificados están commiteados.
