---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 01
subsystem: tooling
tags: [baseline, typecheck, tests, migrations]
requires: []
provides:
  - "221-TYPECHECK-BASELINE.md: línea de base de typecheck, tests y migraciones de la fase"
affects: [221-02, 221-03, 221-04, 221-05, 221-21]
key-files:
  created:
    - .planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/221-TYPECHECK-BASELINE.md
    - .planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/221-01-SUMMARY.md
  modified: []
decisions: []
requirements: [COM-01, COM-07]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 01: Línea de base y comprobación de la 220.1 Summary

Línea de base de la fase 221 escrita sobre el HEAD `c6723f12c` (con `origin/master` mezclado): la 220.1 dejó todo lo que la fase da por hecho (9 de 9), nada de código cambió.

## Qué se hizo

- Worktree limpio al empezar (`git status --short` vacío), rama `feat/comunidad-2`, HEAD de partida `c6723f12c`.
- Comprobadas las 9 cosas que la fase espera de la 220.1: todas presentes, con línea (tabla en la línea de base). `GIFT_WEEKLY_CAP = 2` sigue existiendo (`gift-rules.ts:71`; el plan 07 opcional de la 220.1 no se ejecutó): se anotó como dato, no es faltante.
- Medidos todos los números con los comandos de `221-EJECUTORES.md`.

Commits:

- `c00e135af` `docs(221-01): línea de base de la fase` (`221-TYPECHECK-BASELINE.md`)
- el commit de este SUMMARY (`docs(221-01): resumen del plan`)

## Resultado exacto de cada comando

| Comando                                                                        | Resultado                                                                                              |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `tsc --noEmit -p el-templo-api/tsconfig.json`                                  | salida 0, 0 líneas (22 s)                                                                              |
| `pnpm --dir el-templo-api lint:tenant`                                         | `DISCREPANCIAS: 0` (317 accesos cubiertos por exenciones; la 220.1 anotó 316)                          |
| `tsc --noEmit -p el-templo-api/tsconfig.test-check.json` (8 GB, `timeout 500`) | terminó con salida 2 en 40 s: 639 líneas, 263 con `error TS` (igual que la 220.1)                      |
| `vue-tsc` app                                                                  | salida 2, 20 errores en 11 pares (idéntico a la 220.1, 220)                                            |
| `vue-tsc` admin                                                                | salida 2, 38 errores en 29 pares (idéntico a la 220.1)                                                 |
| `vitest run` app sin exclusiones                                               | 165 archivos (164 verdes, 1 rojo), 2941 tests (2939 verdes, 2 rojos, ambos de `level-display.test.ts`) |
| Manifiesto ISO-01                                                              | `ENTRADAS_BASELINE = 624` (`iso-01-manifiesto.test.ts:534`)                                            |
| Migraciones                                                                    | rama 0367, `origin/master` 0366, `origin/staging` 0366; libres 0368, 0369, 0370                        |

Integración de la API (un archivo por vez, con base plantilla ya armada: no hubo corrida de 4 a 5 minutos):

| Archivo                         | Verdes | Rojos | Tiempo |
| ------------------------------- | ------ | ----- | ------ |
| `encuentros/member-read`        | 13/13  | 0     | 58 s   |
| `encuentros/signup`             | 15/15  | 0     | 47 s   |
| `encuentros/push`               | 13/13  | 0     | 50 s   |
| `encuentros/admin-create`       | 32/32  | 0     | 102 s  |
| `encuentros/admin-edit`         | 18/18  | 0     | 60 s   |
| `encuentros/consent-country`    | 5/5    | 0     | 39 s   |
| `tenancy/iso-01-manifiesto`     | 13/13  | 0     | 34 s   |
| `aura/gifts-push` (extra)       | 6/13   | 7     | 58 s   |
| `aura/gift-eligibility` (extra) | 33/34  | 1     | 60 s   |

Rojos previos que siguen rojos con la base plantilla (no se arreglan): `gifts-push` (7 casos que leen la bandeja: 1, 2, 3, 4, 5, 10, 11), `gift-eligibility` ("ordena por hora de reserva y, sin reserva, por hora de check-in") y `level-display` de la app (2 casos). Ninguno pasó a verde. No se corrió `inbox-routes.test.ts`.

## Desviaciones del plan

Ninguna en el contenido. Dos agregados menores: se corrieron `gifts-push` y `gift-eligibility` (el orquestador pidió registrar su estado) y se pasó prettier al documento de línea de base antes de commitear.

## Para el orquestador

- Nada impide arrancar el plan 02. Los números de partida son los esperados: manifiesto 624, 0368 a 0370 libres, API 0 errores, `lint:tenant` 0.
- La línea de base está en `/home/franco/projects/et-comunidad-2/.planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/221-TYPECHECK-BASELINE.md`, con las secciones `## Pares de la app` y `## Pares del admin` (los dos bloques son la salida literal del comando).
- Con la base plantilla cada archivo de integración tarda 34 a 102 s: para los planes siguientes, 590 s de `timeout` sobra.
- Archivos tocados fuera de `.planning/phases/221-*`: ninguno. Los archivos temporales quedaron en el scratchpad de la sesión.
- Dato para el plan 04 en adelante: `GIFT_WEEKLY_CAP` sigue vigente (tope de 2 por persona y semana); no afecta al Olimpo.

## Self-Check: PASSED

- `221-TYPECHECK-BASELINE.md` existe, con las 9 secciones y los dos bloques de pares idénticos a la salida literal (comparados con `diff`).
- Commit `c00e135af` existe en `feat/comunidad-2`.
