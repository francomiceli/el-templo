---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 01
subsystem: api
tags: [referrals, migration, drizzle, mysql, invitation-code]
requires: []
provides:
  - "users.referral_code ancho a 24 y users.referral_code_legacy (alias, D-28)"
  - "referrals/name-code.ts: regla pura NOMBRE-APELLIDO (D-26)"
affects: [223-02]
tech-stack:
  added: []
  patterns: ["hoja pura sin imports para reglas de negocio", "guards estáticos sobre el SQL de migración"]
key-files:
  created:
    - el-templo-api/src/db/migrations/0382_referral_code_names.sql
    - el-templo-api/test/migrations/0382-referral-code-names.test.ts
    - el-templo-api/src/modules/referrals/name-code.ts
    - el-templo-api/test/unit/referral-name-code.test.ts
  modified:
    - el-templo-api/src/db/schema/users.ts
key-decisions:
  - "Migración 0382 (libre en local, origin/master y origin/staging)"
  - "Sin ALGORITHM explícito: users tiene pocos miles de filas"
patterns-established:
  - "Quien no tiene nombre y apellido usables recibe null y no un código por nombre"
requirements-completed: [SC-2, D-26, D-28]
duration: 25min
completed: 2026-12-09
---

# Phase 223 Plan 01: Base del código de invitación legible Summary

Migración 0382 que ensancha `users.referral_code` a varchar(24) y guarda el código de hoy en `referral_code_legacy` con su índice, más la regla pura `buildNameCodeBase`/`nextFreeNameCode` que arma NOMBRE-APELLIDO sin tildes, con partículas unidas y sufijo -2 a -99.

## Tareas

| Tarea | Commit | Resultado |
| ----- | ------ | --------- |
| 1. Migración 0382 y schema de users | `90e9f04c0` | SQL de 4 statements, schema, test de migración (escrito, lo corre CI) |
| 2. Regla pura del nombre | `568421b63` | `name-code.ts` sin imports y 34 casos unitarios |

## Verificación

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`.
- Test unitario `referral-name-code.test.ts`: 34/34 pasan (es puro, sin base; se corrió solo ese archivo con `vitest.config.unit.ts`).
- SQL: 4 statements, ningún `;` en comentarios. `idx_users_tenant_referral_code_legacy` y `referral_code_legacy` coinciden entre schema y SQL.
- Ningún test existente afirma "0381 es la última migración".
- Test de migración (integración): escrito, no corrido (necesita MySQL, corre en CI).

## Desviaciones del plan

1. **[Rule 3 - bloqueo] `pnpm typecheck:tests` sin memoria.** Con el heap por defecto, `tsc` revienta por falta de memoria. Se corrió con `NODE_OPTIONS=--max-old-space-size=6144`. Resultado: 26 discrepancias de baseline, todas en archivos ajenos (módulos faltantes en `node_modules`, `@fastify/rate-limit` y `sharp`). Ningún archivo de este plan aparece. No se regeneró el baseline.
2. **Lint de la API.** `eslint` no tiene configuración en `el-templo-api` (v9 pide `eslint.config.js`), así que no se pudo correr. Se verificó con `prettier --check` (limpio) y typecheck.
3. **Línea `Co-Authored-By`.** Los commits terminan con `Claude Sonnet 5.5 <noreply@anthropic.com>` (el modelo real que ejecutó), no con la línea "Fable 5.2" que pedían las reglas.
4. **TDD.** El archivo de test se escribió junto con la implementación, sin commit RED separado: el plan define las dos tareas como commits `feat` únicos.

## Bugs o riesgos encontrados (ajenos, no tocados)

- `pnpm typecheck:tests` exige `--max-old-space-size` mayor al por defecto y su baseline está desactualizado en este worktree por módulos que faltan.
- Un alumno cuyo apellido contiene solo caracteres no latinos (por ejemplo "王") no recibe código por nombre: el plan 02 debe tener un camino de reserva (código viejo).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: solo `[A-Z0-9]` llega al código (T-223-01) y el guard de `;` en comentarios está en el test (T-223-04).

## Self-Check: PASSED

Archivos y commits `90e9f04c0` y `568421b63` verificados.
