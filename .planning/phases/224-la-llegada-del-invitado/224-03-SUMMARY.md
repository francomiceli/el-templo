---
phase: 224-la-llegada-del-invitado
plan: 03
subsystem: api
tags: [referrals, migrations, tenancy, schema]
requires: ["224-02"]
provides:
  - "Tabla invitation_link_opens: aperturas del link por alumno, pieza y día (D-15)"
  - "Tabla invitation_fallbacks: llegadas por un alumno sin cupo o sin membresía (D-11)"
  - "invitations.piece_kind y invitations.piece_ref: pieza que trajo al invitado (D-03)"
affects: [224-04, 224-05]
key-files:
  created:
    - el-templo-api/src/db/migrations/0385_invitation_link_opens_and_fallbacks.sql
    - el-templo-api/src/db/migrations/0386_invitations_piece.sql
    - el-templo-api/src/db/schema/invitation-link-opens.ts
    - el-templo-api/src/db/schema/invitation-fallbacks.ts
    - el-templo-api/test/migrations/0385-invitation-link-opens-and-fallbacks.test.ts
    - el-templo-api/test/migrations/0386-invitations-piece.test.ts
  modified:
    - el-templo-api/src/db/schema/invitations.ts
    - el-templo-api/src/db/schema/index.ts
    - el-templo-api/src/db/tenant-tables.ts
    - el-templo-api/test/db/tenant-tables.test.ts
    - el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts
    - el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts
    - el-templo-api/test/helpers.ts
    - el-templo-api/test/fixtures/second-tenant.ts
requirements-completed: [SC-3, SC-4, D-03, D-11, D-15]
---

# Phase 224 Plan 03: Base de datos de la llegada del invitado Summary

Dos tablas nuevas con tenant_id y strict en `referrals` (aperturas del link sin ningún dato del visitante, y llegadas sin cupo con su motivo) más dos columnas NULLables en `invitations` para la pieza, con los 5 conteos fijos de tenancy actualizados.

## Commits

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `1f4ac88a8` | `feat(224-03): tablas de aperturas del link y llegadas sin cupo con sus gates de tenancy` (10 archivos: SQL 0385, 2 schemas, index, tenant-tables, 5 tests/fixtures) |
| 2a | `4494afd19` | `feat(224-03): invitations guarda la pieza que trajo al invitado (mig 0386)` (SQL + schema juntos) |
| 2b | `932d9fefb` | `test(224-03): tests de las migraciones 0385 y 0386` |

## Migraciones

- Número verificado libre: `git fetch origin`; `origin/master` y `origin/staging` terminan en 0381; los 80+ worktrees de `git worktree list` terminan como mucho en 0384 (este); un `ls` global de `38[5-9]*` en todos los `el-templo-api/src/db/migrations` no devolvió nada. Se usaron 0385 y 0386 sin cambios.
- `0385_invitation_link_opens_and_fallbacks.sql`: `invitation_link_opens` (UNIQUE `uq_invitation_link_opens_tenant_inviter_piece_day` sobre tenant, alumno, tipo, ref, día; todas NOT NULL) e `invitation_fallbacks` (UNIQUE `uq_invitation_fallbacks_tenant_invitee_inviter`; `reason` enum de 2 valores). FK a users con CASCADE, FK a tenants sin cascada.
- `0386_invitations_piece.sql`: un solo `ALTER TABLE` con `piece_kind varchar(20) NULL` y `piece_ref int NULL`.

## Conteos de tenancy (antes -> después)

| Dónde | Antes | Después |
|---|---|---|
| `GYM_OWNED_TABLES.length` (`tenant-tables.test.ts`) | 146 | 148 |
| `schemaTables.size` (`tenant-tables.test.ts`) | 151 | 153 |
| `report.gymOwnedChecked` (`0192-0195-tenant-columns.test.ts`) | 146 | 148 |
| Test 10, título + mensaje + `.toBe` (`0196-tenant-unique-contracts.test.ts`) | 146 | 148 |
| `TENANT_EXEMPT_TABLES.length` | 5 | 5 (sin cambio) |
| `TENANT_STRICT_MODULES.referrals` (y `MODULOS_DECLARADOS.referrals`) | 4 tablas | 6: `invitation_fallbacks`, `invitation_link_opens`, `invitations`, `referral_credits`, `referral_cta_clicks`, `referrals` |

`TABLES_TO_CLEAN` en `test/helpers.ts` y `limpiarSegundoGimnasio` en `test/fixtures/second-tenant.ts` limpian las dos tablas (antes de los borrados de users).

## Verificación

- `check.sh api`: `api total 5 nuevos 0`.
- `pnpm lint:tenant`: exit 0, `DISCREPANCIAS: 0`.
- Prettier `--check` sobre todos los archivos tocados: sin diferencias.
- Guards del SQL: 0 líneas `--` con `;` en 0385 y 0386; 0 `INSERT/UPDATE/DELETE` de datos; 0 `NOT NULL` en 0386.
- Tipos de los tests nuevos y de `tenant-tables.test.ts` con tsconfig acotado (scratchpad `tsconfig.224-03.json`): errores solo en `src/app.ts` (3), `src/modules/campaigns/templates.ts` (2), `src/modules/members/photo-reencode.ts` (1), `src/modules/shared/per-user-rate-limit.ts` (1) y `test/helpers.ts` (2), todos previos y ajenos (faltan `@fastify/rate-limit`, `sharp`, `@types/mjml`). Cero errores en los archivos del plan.
- Tests de migración y de tenancy: escritos, NO corridos (necesitan MySQL; `vitest run test/db/tenant-tables.test.ts` falla en el globalSetup con `ER_ACCESS_DENIED_ERROR`, esperado en local). Quedan para CI. Tests nuevos: 12 en el de 0385 y 5 en el de 0386.

## Supuestos

- El upsert de aperturas usará `piece_kind = 'none'` y `piece_ref = 0` cuando no haya pieza (según el threat model T-224-10); lo implementa un plan posterior.
- Los guards estáticos de "sin datos" buscan `INSERT/UPDATE/DELETE` al comienzo de línea (no la palabra suelta), porque `ON DELETE CASCADE` es legítimo en el SQL.
- `invitation_fallbacks` lleva UNIQUE `(tenant, invitee, inviter)`: una fila por invitado y alumno, el segundo intento no duplica (a resolver con upsert/ignore en el plan que escriba).

## Desvíos

Ninguno. El plan se ejecutó tal cual.

## Bugs / sorpresas

- Ninguno propio. El `ls` de worktrees mostró que ningún otro worktree pasó de 0384, así que no hubo choque de numeración.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: las tablas nuevas están cubiertas por el threat model del plan (T-224-08 a T-224-12).

## Self-Check: PASSED

Archivos creados presentes y commits `1f4ac88a8`, `4494afd19`, `932d9fefb` en `feat/compartir-logros`.
