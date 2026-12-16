---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 23
subsystem: api-admin
tags: [admin, ficha, sin-asistencia, camino, tenancy, solo-lectura]
requirements: [REQ-13]
key-files:
  modified:
    - el-templo-api/src/modules/members/routes.ts
    - el-templo-api/src/modules/members/schemas.ts
    - el-templo-api/src/modules/reports/absences.ts
    - el-templo-api/src/modules/reports/types.ts
    - el-templo-api/src/modules/reports/schemas.ts
  created:
    - el-templo-api/test/members/ficha-camino-goal.test.ts
    - el-templo-api/test/reports/inactive-pain-point.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 23: lo que el alumno contestó, a la vista del staff (API)

Dos campos nuevos en dos respuestas que ya existían. Sin rutas nuevas, sin migración, sin tablas, sin escritura: es solo lectura para el staff (F-04: no hay pantalla de encendido).

## Lo que quedó disponible para el admin (insumo de 228-24)

- Ficha: `GET /api/admin/members/:userId` suma la clave `caminoGoal` (string o `null`): `calistenia | fuerza | resistencia | bajar_peso`, o null si no eligió (o no hay perfil). Se devuelve lo guardado, sin enum en el schema de respuesta.
- Sin asistencia: `GET /api/admin/reports/inactive` suma `painPoint` (string o `null`) en cada fila: `tiempo | constancia | no_se_por_donde | ambiente | resultados | nada`, o null si no contestó. La exportación a Excel no cambia.
- `avatarType`, `onboardingProfile` y el resto de las respuestas quedan exactamente igual (solo se agregaron claves).

## Commits

- `593ecb2bd` feat(228-23): la ficha del alumno trae caminoGoal
- `7ff61e28c` feat(228-23): Sin asistencia trae painPoint por fila

## Qué se hizo

- `members/routes.ts`: `caminoGoal: memberProfiles.caminoGoal` en el mismo select del perfil (mismo `tenantWhere`) y `caminoGoal: profile?.caminoGoal ?? null` en la respuesta, debajo de `avatarType`. No se toca el recorte para el rol ciego a finanzas (el objetivo no es dato financiero).
- `members/schemas.ts`: `caminoGoal` declarado solo en `getMemberSchema.response[200]` (no en `memberProfileSchema`, que lo comparten otras respuestas).
- `reports/absences.ts`: `mp.pain_point AS painPoint` y `LEFT JOIN member_profiles mp ON mp.tenant_id = ${ctx.tenantId} AND mp.user_id = e.userId` en la misma consulta de ausentes (sin N+1; `user_id` es UNIQUE global, no duplica filas; quien no tiene perfil sigue en la lista). `EpisodeRow`, `fetchEpisodes` y `listAbsentMembers` lo pasan. La pelotita y el seguimiento usan la misma consulta y no cambian.
- `reports/types.ts` y `reports/schemas.ts`: `painPoint` en `InactiveReportRow` y en `inactiveReportSchema`.

## Verificación (primer plano, de a un archivo)

- `tsc --noEmit -p .` (API): 0 errores.
- `lint-tenant` (`tsx src/db/scripts/lint-tenant.ts`): `DISCREPANCIAS: 0`.
- `test/members/ficha-camino-goal.test.ts`: 7 de 7 (6 del plan + un caso de perfil de otro gimnasio).
- `test/reports/inactive-pain-point.test.ts`: 8 de 8 (7 del plan + un caso de perfil de otro gimnasio).
- `test/members/members.test.ts`: 91 de 91 (sin tocar).
- `test/reports/inactive-followup.test.ts`: 19 de 19 (sin tocar).
- `test/tenancy/iso-03-members-ficha.test.ts`: 51 de 51.
- `test/tenancy/iso-01-manifiesto.test.ts`: 13 de 13 (baseline 668, sin tocar `test/tenant-manifest.ts`).
- `test/entrada/puertas-de-entrada.test.ts`: 24 de 24. `test/entrada/contrato-app-vieja.test.ts`: 25 de 25. `git diff` de `test/entrada/` vacío.
- Ojo: `iso-03-members-ficha` tardó más de 180 s y el sistema lo pasó a segundo plano; terminó solo, sin bucles de espera, y recién después corrí el siguiente archivo.

## Mutaciones (de a una, revertidas; árbol limpio después)

1. Sacar `caminoGoal` del schema de respuesta de la ficha: 5 de los 6 casos de entonces en rojo (los que leen la clave); el de gimnasio 2 sigue verde como corresponde (404). Devuelto: verde.
2. Sacar `mp.tenant_id = ${ctx.tenantId}` del JOIN de ausentes: `lint-tenant` NO lo detecta (DISCREPANCIAS: 0, porque la consulta es SQL crudo y ya tiene el filtro en otros JOIN) y los 7 tests del plan siguen verdes, porque `user_id` es UNIQUE global y ningún caso legítimo pone dos perfiles para el mismo alumno. Para que algo lo detecte se agregó el caso «un perfil marcado de otro gimnasio con el mismo user_id no se lee»: con la mutación cae; sin ella pasa. Hallazgo para el plan: la red de tenancy sola no cubre este JOIN.
3. Sacar el `tenantWhere(memberProfiles, ctx)` de la ficha: caen 6 de 7 (la lectura sin gimnasio revienta en el módulo estricto, que lo atrapa, y el caso de perfil ajeno también cae).

## Desvíos del plan

- Se agregaron dos casos al plan (uno por archivo): un perfil de otro gimnasio con el `user_id` del alumno de El Templo no se lee. Sin ellos la mutación 2 no tenía quién la detectara.
- `goalType: "muscle_up"` en el caso del cuestionario viejo (valor real del enum; el plan no daba el valor).
- Los tests usan `createMemberInPhysicalBranch` y `ownerToken` de `test/invitations/` en vez del `createMember` local de `members.test.ts`: el primero crea el alumno con su gimnasio por `tenantValues`, sin ids fijos.
- El pie de los commits usa la atribución del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.

## Decisiones tomadas

- La exportación a Excel de Sin asistencia NO suma columna (el plan no la pide).
- `caminoGoal` y `painPoint` salen tal cual están guardados, sin `enum` en el schema de respuesta (la validación es al escribir).

## Textos [BORRADOR]

Ninguno (solo claves, sin textos para el alumno).

## Para Franco

- ¿La exportación a Excel de Sin asistencia suma la columna «¿Qué no te funcionó?»? Hoy no.

## Self-Check: PASSED

Commits `593ecb2bd` y `7ff61e28c` y los dos archivos de test verificados en el árbol.
