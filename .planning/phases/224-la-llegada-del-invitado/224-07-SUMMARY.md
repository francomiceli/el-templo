---
phase: 224-la-llegada-del-invitado
plan: 07
subsystem: api
tags: [referrals, invitations, fallback, tenancy]
requires: ["224-06"]
provides:
  - "POST /api/members/referrals/invitations/fallback: anota la llegada por un alumno sin cupo o sin membresía"
  - "recordInvitationFallback (referrals/invitation-fallback.ts)"
affects: [224-12]
key-files:
  created:
    - el-templo-api/src/modules/referrals/invitation-fallback.ts
    - el-templo-api/test/invitations/fallback.test.ts
  modified:
    - el-templo-api/src/modules/referrals/invitation-schemas.ts
    - el-templo-api/src/modules/referrals/routes.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
    - el-templo-api/test/tenancy/iso-03-referrals.test.ts
    - el-templo-api/test/tenancy/iso-03-cobertura-analytics-resto.test.ts
requirements-completed: [SC-3, SC-4, D-10, D-11, D-14]
---

# Phase 224 Plan 07: Llegada sin cupo Summary

Ruta del alumno que anota, de forma idempotente, que llegó por un alumno sin cupo o sin membresía y por cuál de los dos motivos, sin tocar el cupo ni la elegibilidad.

## Contrato de la ruta

`POST /api/members/referrals/invitations/fallback` (solo rol `member`; staff 403; sin token 401).

- Body: `{ code }` (`additionalProperties: false` + `rejectUnknownBodyKeys`: una clave extra da 400).
- El invitado es SIEMPRE el `userId` del token.
- 200: `{ recorded: true, reason: "inviter_quota_exhausted" | "inviter_not_member" }` cuando quien invita no puede; `{ recorded: false, reason: null }` cuando sí puede invitar o el código es el propio.
- 404 `reason: inviter_not_found` si el código no existe (o es de otro gimnasio).
- Repetirla no duplica: `onDuplicateKeyUpdate` no-op sobre la UNIQUE `(tenant_id, invitee_user_id, inviter_id)`; se conservan el primer motivo y la primera fecha.
- La regla sale solo de `InvitationRules.evaluateInviterCanInvite`; el servicio no contiene ninguna cuenta de cupo propia.

## Commits

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `2d2a4f5e5` | `feat(224-07): queda anotado quien llega por un alumno sin cupo (D-11)` |
| 2 | `97ad85e2e` | `test(224-07): llegada sin cupo, aislamiento y cobertura ISO-03` |

## Conteos (antes -> después)

| Dónde | Antes | Después |
|---|---|---|
| `ENTRADAS_BASELINE` (iso-01-manifiesto) | 654 | 655 (con su línea de historia) |
| `CASOS_BASELINE` (iso-03-cobertura-analytics-resto) | 66 | 67 (con su línea de historia y comentario de `ARCHIVOS_BATERIA`) |
| Conteos de tablas (`GYM_OWNED_TABLES`, etc.) | 148 / 153 / 148 | sin cambio (no hay tabla nueva) |

Valores reales verificados en los archivos antes de editar (654 y 66).

## Verificación

- `check.sh api`: `api total 5 nuevos 0`.
- `pnpm lint:tenant`: exit 0, `DISCREPANCIAS: 0`, sin entradas nuevas en la allowlist.
- Prettier `--check` sobre los 8 archivos del plan: sin diferencias.
- Grep: 0 apariciones de `quota_month`/`quotaMonth` en `invitation-fallback.ts`; `userId` solo del token en la ruta.
- Tipos de los 3 archivos de test con tsconfig acotado (scratchpad `tsconfig.224-07.json`): solo errores previos y ajenos (`src/app.ts` 3, `campaigns/templates.ts` 2, `photo-reencode.ts` 1, `per-user-rate-limit.ts` 1, `test/helpers.ts` 2); cero propios.
- Tests: escritos y NO corridos (necesitan MySQL, quedan para CI). `fallback.test.ts` tiene 10 casos (cupo agotado, sin membresía, doble llamada, sí puede invitar, código propio, inexistente, staff coach+recepción, sin token, clave extra, cupo y `invitations` intactos). ISO-03: 2 casos nuevos (aislamiento 404 sin filas en ningún gimnasio, y control 200 con `tenant_id = 1`).

## Supuestos

- El caso "código propio" lo prueba dándole a la persona del token un código propio sin membresía: la ruta responde `recorded: false` por la comparación `inviterId === inviteeUserId`, antes de evaluar el cupo.
- La lista `RUTAS_NUEVAS_DE_ESTE_ARCHIVO` y el docblock de `iso-03-referrals.test.ts` pasan de 10 a 11 rutas (el test de precondiciones solo documenta la lista).
- El caso de staff cubre `coach` y `recepcion` en un solo `it` (un loop), para mantener 10 `it(` literales como pide el criterio.

## Desvíos

Ninguno.

## Notas para el siguiente

- Plan 12 (app): llamar a esta ruta una sola vez al mostrar la oferta de primera sesión; un 404 o un error no debe bloquear la oferta (es medición, no puerta).

## Self-Check: PASSED

Archivos creados presentes y commits `2d2a4f5e5` y `97ad85e2e` en `feat/compartir-logros`.
