---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 05
subsystem: api
tags: [visibilidad, comunidad, olimpo, privacidad, fastify, d-01, d-02, d-09]
requires:
  - phase: 218-01
    provides: reglas puras en community-visibility.ts (resolveCommunityVisibility, appearsInAttendees, parseCommunityChange, planCommunityUpdate)
  - phase: 218-02
    provides: columnas member_profiles.community_general y community_olimpo
provides:
  - "ViewerCommunityState con preferences, defaultInput y visibility"
  - "setCommunityVisibility(db, ctx, userId, change: CommunityChange)"
  - "PUT /api/members/scheduling/attendees/visibility con visible (1.9.x) o general/attendees/olimpo"
  - "GET /auth/me con communityGeneral, communityAttendees, communityOlimpo y communityOlimpoAllowed"
  - "effectiveVisible eliminada del código y de los tests"
affects: [218-10, 218-11, 218-12]
key-files:
  modified:
    - el-templo-api/src/modules/scheduling/community-service.ts
    - el-templo-api/src/modules/scheduling/attendees-service.ts
    - el-templo-api/src/modules/scheduling/routes.ts
    - el-templo-api/src/modules/scheduling/schemas.ts
    - el-templo-api/src/modules/scheduling/community-visibility.ts
    - el-templo-api/src/modules/aura/gift-eligibility.ts
    - el-templo-api/src/modules/auth/routes.ts
    - el-templo-api/test/unit/community-visibility.test.ts
key-decisions:
  - "Sin ruta nueva ni cambio en tenant-manifest: el PUT existente cambia de contrato"
  - "El BadRequestError del cuerpo vacío o mezclado se lanza dentro del try, así sale 400 por handleServiceError"
requirements-completed: [VIS-01, VIS-02, VIS-04]
completed: 2026-11-26
---

# Fase 218 Plan 05: el servidor entero pasa a la visibilidad por partes Summary

**Todos los caminos de lectura (lista de anotados, caras del día, regalos entre compañeros, ocultos de los textos de regalos, estado propio y `/auth/me`) deciden con el general más "quiénes van" a través de `community-visibility.ts`; el interruptor guarda cada parte aparte, la app 1.9.x sigue funcionando con `{visible}` y `effectiveVisible` ya no existe.**

## Commits

- `37dbd5bc1` feat(218-05): el estado del alumno y los ocultos consideran el general
- `28ef7c98f` feat(218-05): anotados, caras, regalos entre compañeros y /me usan el general
- `9ac6b6b10` feat(218-05): el interruptor guarda cada parte y se retira effectiveVisible

## Qué se hizo

**Tarea 1 (`community-service.ts`):** `ViewerCommunityState` suma `preferences`, `defaultInput` y `visibility`; `visible` pasa a ser `visibility.inAttendees` y `preference` sigue siendo la preferencia de quiénes van. `getViewerCommunityState` lee `communityGeneral` y `communityOlimpo` en el mismo `select` y los mismos `leftJoin` con `tenantWhere`. `hiddenCommunityUserIds` lee `communityGeneral` y usa `appearsInAttendees` (estar fuera del Olimpo no cuenta).

**Tarea 2:** `attendees-service.ts` (`loadSlotBookers` y `visibleBookers`) y `gift-eligibility.ts` (`listEligibleClassmates`) leen `communityGeneral` y filtran con `appearsInAttendees`. `auth/routes.ts` suma `communityGeneral` y `communityOlimpo` a la lectura de `member_profiles` que ya existía (sin consulta extra) y responde los cuatro campos nuevos; `communityVisible` sigue siendo `inAttendees`. `/me` no tiene schema de respuesta, así que no se pierde ningún campo al serializar.

**Tarea 3:** `setCommunityVisibility` recibe un `CommunityChange`, relee el estado, pide el plan a `planCommunityUpdate` (sin casos propios), mapea `general` a `communityGeneral`, `attendees` a `communityVisible` y `olimpo` a `communityOlimpo` solo para las claves presentes, y hace el mismo upsert (sin mirar `affectedRows`). Si el plan rechaza (menor que pide el Olimpo) lanza `BadRequestError("El Olimpo es para mayores de 18.")` antes de escribir. `communityVisibilitySchema` ya no tiene `required` en el body (cuatro booleanos opcionales, `additionalProperties: false`) y la respuesta 200 declara los seis campos. La ruta usa `parseCommunityChange`: cuerpo mezclado da 400 "No mezcles visible con general, attendees u olimpo.", cuerpo vacío da 400 "Falta el interruptor a cambiar.". El id sale solo de `request.user.userId`. Se borra `effectiveVisible` y el test unitario equivalente pasa a `resolveCommunityVisibility(...).attendees` (3 casos).

## Comprobaciones (acceptance_criteria)

- `grep -rn effectiveVisible el-templo-api/src el-templo-api/test`: vacío.
- `grep -c "olimpoAllowed" schemas.ts`: 2. `grep -c "parseCommunityChange(request.body)" routes.ts`: 1. `grep -c "planCommunityUpdate(" community-service.ts`: 1.
- `required: ["visible"]` en schemas.ts: ya no existe (el body no tiene `required`).
- Los cuatro campos nuevos de `/me`: presentes en `auth/routes.ts` (L1227 a L1230); `communityVisible,` sigue en la respuesta (L1222).
- `git diff HEAD~3 --stat -- el-templo-api/test/tenant-manifest.ts`: vacío.
- `node_modules/.bin/tsc --noEmit` (API): 0 errores.
- `pnpm lint:tenant`: DISCREPANCIAS: 0.
- `test/unit/community-visibility.test.ts` (config unit): 58 tests en verde.
- `pnpm typecheck:tests`: 0 errores TS en total (ningún archivo de test tocado queda roto de tipos).
- Prettier sobre los 8 archivos: sin cambios pendientes.
- Tests de integración: NO se corrieron (queda para CI; este plan no agrega ninguno, son del plan 10).

## Inventario final de lecturas de visibilidad (privacidad)

Resultado de `grep -rn "effectiveVisible\|communityVisible\|community_visible\|communityGeneral\|communityOlimpo\|hiddenCommunityUserIds\|appearsInAttendees\|resolveCommunityVisibility\|getViewerCommunityState" el-templo-api/src` (sin migraciones), uno por uno:

| Lugar | Veredicto |
| --- | --- |
| `auth/routes.ts` L1115-1117 (select) y L1142-1150 | OK: `resolveCommunityVisibility` con general + quiénes van + Olimpo; `communityVisible` = `inAttendees` |
| `auth/routes.ts` L1222-1230 (respuesta) | OK: solo expone el estado del propio usuario |
| `scheduling/attendees-service.ts` L162-163 y L209 (`loadSlotBookers`/`visibleBookers`) | OK: `appearsInAttendees` con general; alimenta la lista de anotados Y las caras del día (`getDayAttendees` reusa las dos funciones) |
| `scheduling/attendees-service.ts` L257 y L352 (`getViewerCommunityState`) | OK: `viewerAccess` usa `state.visible` = `inAttendees` (reciprocidad con general) |
| `aura/gift-eligibility.ts` L259 (`getViewerCommunityState`, `giverAccess`) | OK: `state.visible` = `inAttendees`; el que regala con general apagado no regala |
| `aura/gift-eligibility.ts` L304-305 y L396 (`listEligibleClassmates`) | OK: `appearsInAttendees` con general; sin cambio de comportamiento salvo el general (D-06/D-07 son del plan 12) |
| `aura/gift-service.ts` L915, `aura/gift-label-inputs.ts` L59, `notifications/inbox-service.ts` L379 (`hiddenCommunityUserIds`) | OK: consumidores de la lista de ocultos, que ya considera el general |
| `scheduling/community-service.ts` L79-81, L131 (`getViewerCommunityState`) | OK: única fuente del estado propio |
| `scheduling/community-service.ts` L174-175 y L195 (`hiddenCommunityUserIds`) | OK: `appearsInAttendees` con general |
| `scheduling/community-service.ts` L213-254 (`setCommunityVisibility`) | OK: escritura, userId del JWT, solo columnas del plan |
| `scheduling/community-visibility.ts` (definiciones y comentarios) | OK: es la fuente de las reglas; `effectiveVisible` borrada |
| `db/schema/member-profiles.ts` L85-99 | OK: definición de columnas y comentarios |

No queda ninguna lectura de `community_visible` fuera de esas funciones; no hay SQL crudo que lea las columnas de visibilidad.

## Desvíos del plan

Ninguno. El plan se ejecutó tal cual.

## Decisiones propias

- Se importó `BadRequestError` en `scheduling/routes.ts` (no estaba importado) para lanzar el 400 dentro del `try`.
- Los cuerpos con `visible` mezclado con partes o vacíos se rechazan en la ruta (no en el schema) porque Ajv con `removeAdditional` no puede expresar "uno u otro" sin `oneOf`; así el mensaje es explícito.

## Tests de integración existentes que quedan rotos (los cubre el plan 10)

Con la respuesta ampliada, `toEqual({ visible, noticeSeen })` falla en:
- `test/scheduling/community-visibility.test.ts` L259 y L265.
- `test/tenancy/iso-03-sched-escritura.test.ts` L1631 (control del PUT del gimnasio 2).

Ambos archivos figuran en `files_modified` del plan 10. El resto de los tests que escriben `communityVisible` directo (attendees, day-attendees, `_gift-fixtures`) siguen valiendo: con `community_general` en NULL rige "prendido".

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas, endpoints ni tablas nuevas.

## Lecciones para los ejecutores siguientes

- `ViewerCommunityState` ahora expone `preferences`, `defaultInput` y `visibility` (`general`, `attendees`, `olimpo`, `olimpoAllowed`, `inAttendees`, `inOlimpo`). Para el Olimpo (fase 221) usar `state.visibility.inOlimpo` y `olimpoAccess`, no recalcular.
- La respuesta del PUT trae siempre seis campos: `visible`, `noticeSeen`, `general`, `attendees`, `olimpo`, `olimpoAllowed`. Todo `toEqual` sobre el cuerpo entero los lleva.
- `setCommunityVisibility` acepta un `CommunityChange` (`{ kind: "legacy", visible }` o `{ kind: "parts", ... }`), no un booleano; los helpers de test que lo llamen directo deben adaptarse.
- Un menor que manda `{ olimpo: true }` recibe 400 con "El Olimpo es para mayores de 18." y no se escribe nada.
- En este worktree sí funcionan los heredocs de Python para editar; los comandos con `cd` a una ruta calculada antes de `git` son rechazados: usar `git` desde el directorio del worktree y rutas relativas a la raíz.

## Self-Check: PASSED

- Commits `37dbd5bc1`, `28ef7c98f` y `9ac6b6b10` existen en `feat/comunidad-2`.
- Archivos modificados presentes; `grep effectiveVisible` vacío; tsc 0; lint:tenant 0; unitario verde.
