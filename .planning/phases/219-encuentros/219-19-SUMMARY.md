---
phase: 219-encuentros
plan: 19
subsystem: verificacion
tags: [uat, verificacion-final, encuentros]
requires:
  - phase: 219-encuentros (planes 01 a 18)
    provides: API, app y admin de encuentros
provides:
  - 219-UAT.md (guía de prueba manual para Franco)
  - verificación local completa de la fase
affects: []
key-files:
  created:
    - .planning/phases/219-encuentros/219-UAT.md
  modified: []
key-decisions:
  - "Ningún chequeo falló, así que no hubo arreglos ni commits fix(219-19)"
  - "Los tests de integración con base quedan para CI: la base de tests local estaba a medio armar"
requirements-completed: [EVT-01, EVT-02, EVT-03, EVT-04, EVT-05, EVT-06]
duration: ~35 min
completed: 2026-11-27
---

# Phase 219 Plan 19: Verificación final y UAT Summary

Todos los chequeos que se pueden correr en local pasan sin arreglos, y Franco tiene `219-UAT.md` con los pasos (a) a (n), (d2) y (g2), las decisiones a confirmar, los textos [BORRADOR] y lo que queda para CI.

## Chequeo → resultado

| Chequeo | Resultado |
|---|---|
| API `tsc --noEmit -p tsconfig.json` | 0 errores |
| API `pnpm lint:tenant` | DISCREPANCIAS 0 |
| API unitarios (`encuentros-rules` 35, `encuentros-notice-copy` 13, `aura-movement-labels` 21, `encuentro-covers-sync` 3) | 72/72 verde |
| API `tsc -p tsconfig.test-check.json` (8 GB) filtrado por `test/encuentros\|0364\|0365\|encuentro` | vacío (la deuda ajena sigue en 263 errores / 639 líneas, sin tocar) |
| App `vue-tsc` | 20 errores = línea de base, 0 nuevos por archivo+código |
| Admin `vue-tsc` | 38 = 36 de base + 2 TS2307 esperados (`encuentro-calendar.test.ts`, `encuentro-wizard.test.ts`) |
| App vitest (6 archivos del plan + `encuentros-store`) | 7 archivos, 265/265 verde |
| Admin tests (config temporal del scratchpad, vitest de la app) | 62/62 verde |
| ESLint app (todos los `.ts`/`.vue` tocados en la fase) | 0 |
| ESLint admin (tocados + `components/comunidad/wizard`) | 0 |
| Grep `evento\|ranking` en copy de app, `types.ts`, `EncuentroPage.vue`, `EncuentroCard.vue` | solo 2 comentarios de código ("avisa con eventos", "evento/ranking" prohibidos); ningún texto de alumno |
| Grep `console.\|: any\|as any` en los archivos de la fase | vacío |
| Grep `drizzle-kit\|db:migrate\|db:push` en los SUMMARY | vacío |
| `test/tenancy/iso-01-manifiesto.test.ts` | 13/13 verde (baseline 622) |
| Integración con base (ver abajo) | no corrieron: queda para CI |

Migraciones 0364 y 0365 siguen libres: máximo en `origin/master` y `origin/staging` = 0362; `et-bot-sp` 0357; `et-192-tren` 0315.

## Tests de integración que quedan para CI

Una sola corrida de `test/encuentros test/migrations/0364 test/migrations/0365 test/db/tenant-tables.test.ts test/tenancy/iso-01-manifiesto.test.ts` y una segunda de `0192-0195` y `0196` (un intento por archivo). La base de tests local estaba a medio armar en los workers (`Table 'eltemplo_test_2.weekly_board_leads' doesn't exist`, `Unknown column 'branches.tenant_id'`, ENUM de Aura sin `encuentro`/`stretch`) y `tenant-tables`, `0192-0195` y `0196` agotaron el hook de 120 s. No se reintentó y no se tocó la base. Lista para CI:

- `test/encuentros/admin-create.test.ts`, `signup.test.ts`, `member-read.test.ts`, `push.test.ts` (cada uno pasó una vez durante su plan).
- `test/encuentros/admin-edit.test.ts` (18 casos, nunca corrió).
- `test/aura/member-aura-movements.test.ts` (3 casos nuevos, nunca corrieron).
- `test/db/tenant-tables.test.ts`, `0192-0195-tenant-columns.test.ts`, `0196-tenant-unique-contracts.test.ts` (conteos 142/147/142, nunca corrieron).
- `test/migrations/0364-encuentros.test.ts` y `0365-aura-source-encuentro.test.ts` (pasaron en sus planes; reconfirmar con base fresca).

## Deviations from Plan

Ninguna. No hubo fallas, así que no se hizo ningún commit `fix(219-19)`. El comando `tsc -p tsconfig.test-check.json` exigió 8 GB (lección del plan 04) y su grep da vacío con salida real de errores ajenos (no es un falso verde).

## Decisiones propias

- En `219-UAT.md` se advierte que staging es un clon de producción con alumnos reales: los avisos de encuentros (publicar, último llamado) podrían llegar a dispositivos reales; se recomienda desmarcar "Avisar al publicar" y probar los avisos programados en una base local.
- El paso (i) del UAT crea el encuentro con cupo 1 desde el alta, en lugar de editar el cupo de uno sin cupo (el plan 15 no garantiza ese camino).

## Pendientes para el orquestador

- Confirmar el CI de los tests listados arriba; si `admin-edit.test.ts` o `member-aura-movements.test.ts` fallan, son los primeros candidatos.
- Franco: UAT en celular (barra fija sobre la barra de abajo) y revisión de las decisiones DP-13, DP-24, DP-45 y DP-46.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-219-63 mitigado con la lista explícita "queda para CI" (acá y en el UAT); T-219-64 sin arreglos de último momento.

## Self-Check: PASSED

`219-UAT.md` existe y contiene "Fiesta de fin de año", "DP-13" y "DP-24", con 0 apariciones de "ranking".
