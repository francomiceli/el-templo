---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 02
subsystem: api
tags: [olimpo, aura, pure-functions, unit-tests]
requires: ["221-01"]
provides:
  - "olimpo-tables.ts: registro de tablas y lista cerrada de lo que cuenta"
  - "olimpo-week.ts: limites de la semana por zona"
  - "olimpo-rank.ts: puestos con empates, corte en 10 y puesto propio"
  - "ledger-references.ts: ATTENDANCE_REVERSAL_REFERENCE (unica definicion)"
affects: [221-03, 221-04, 221-12]
key-files:
  created:
    - el-templo-api/src/modules/aura/ledger-references.ts
    - el-templo-api/src/modules/aura/olimpo-tables.ts
    - el-templo-api/src/modules/aura/olimpo-week.ts
    - el-templo-api/src/modules/aura/olimpo-rank.ts
    - el-templo-api/test/unit/olimpo-tables.test.ts
    - el-templo-api/test/unit/olimpo-week.test.ts
    - el-templo-api/test/unit/olimpo-rank.test.ts
  modified:
    - el-templo-api/src/modules/attendance/service.ts
    - el-templo-api/src/modules/aura/movement-labels.ts
decisions: []
requirements: [COM-01, COM-03, COM-04]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 02: Reglas puras del Olimpo Summary

Qué Aura cuenta (lista cerrada con red contra el ENUM), semana lunes a lunes por zona horaria y puestos con empates (1, 1, 3), corte en 10 y puesto propio, todo como funciones puras con tests que muerden. Nada lee la base.

## Qué se hizo

- Comprobado al empezar: `221-TYPECHECK-BASELINE.md` sin ningún "FALTA" y `GIFT_REFERENCE` con `gift`, `void`, `giver` y `giverVoid` (`gift-rules.ts`, bloque de `GIFT_REFERENCE`).
- Tarea 1: `ATTENDANCE_REVERSAL_REFERENCE` en `ledger-references.ts` (única definición del texto en `src/`; `grep -rn --include=*.ts '"attendance_reversal"' el-templo-api/src` devuelve solo `ledger-references.ts:11`). `attendance/service.ts` la importa y la usa en `spend` (1 import + 1 línea); `movement-labels.ts` borró la constante local `REVERSAL_REFERENCE`, importa la compartida y la usa en la comparación. `olimpo-tables.ts` con `OLIMPO_TABLES`, `OLIMPO_TABLE_KEYS`, `OLIMPO_WEEK_SOURCES`, `olimpoTable`, `OLIMPO_BOARD_SIZE`.
- Tarea 2: `olimpo-week.ts`.
- Tarea 3: `olimpo-rank.ts`.

## Commits

- `ca1f996ad` feat(221-02): tablas del Olimpo y lista cerrada de lo que cuenta
- `1a6320b76` feat(221-02): la semana del Olimpo por zona horaria
- `543cd8b62` feat(221-02): puestos del Olimpo con empates y corte en 10
- el commit de este SUMMARY: `docs(221-02): resumen del plan`

## Exports nuevos (firmas)

`el-templo-api/src/modules/aura/ledger-references.ts`

- `const ATTENDANCE_REVERSAL_REFERENCE = "attendance_reversal"`

`el-templo-api/src/modules/aura/olimpo-tables.ts`

- `interface OlimpoTableDef { key; name; blurb; rule; filter: () => SQL }`
- `const OLIMPO_BOARD_SIZE = 10`
- `const OLIMPO_WEEK_SOURCES` (`as const satisfies readonly AuraSourceType[]`, 8 tipos)
- `const OLIMPO_TABLES: readonly OlimpoTableDef[]` (`semana`, `recibida`)
- `const OLIMPO_TABLE_KEYS: readonly string[]`
- `function olimpoTable(key: string): OlimpoTableDef | null`

`el-templo-api/src/modules/aura/olimpo-week.ts`

- `type OlimpoWeekKey = "esta" | "pasada"`, `const OLIMPO_WEEK_KEYS`
- `interface OlimpoWeekWindow { key; monday; from: Date; to: Date }`
- `function olimpoWeekWindow(tz: string, now: Date, key: OlimpoWeekKey): OlimpoWeekWindow`

`el-templo-api/src/modules/aura/olimpo-rank.ts`

- `interface OlimpoEntry { userId; aura; lastAt; lastId }`, `OlimpoRankedRow { userId; aura; rank; shared; repeat }`, `OlimpoBoard { rows; cut; me }`
- `function rankOlimpo(entries, opts: { size: number; meUserId: number | null }): OlimpoBoard`
- `function olimpoTopRanks(entries, maxRank: number): Array<{ userId; rank; aura }>`

## Resultado exacto de cada comando

| Comando                                                                                   | Resultado                                                                                                                                                     |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RED de cada test antes de implementar                                                     | los tres fallaron por módulo inexistente (`Cannot find module`)                                                                                               |
| `olimpo-tables.test.ts`                                                                   | 13 de 13                                                                                                                                                      |
| `olimpo-week.test.ts`                                                                     | 7 de 7                                                                                                                                                        |
| `olimpo-rank.test.ts`                                                                     | 19 de 19 (19 `it`, mínimo pedido 12)                                                                                                                          |
| Los cuatro juntos (`olimpo-rank`, `olimpo-week`, `olimpo-tables`, `aura-movement-labels`) | 4 archivos, 62 tests verdes. `aura-movement-labels.test.ts` pasa sin haberlo modificado                                                                       |
| `tsc --noEmit -p el-templo-api/tsconfig.json`                                             | salida 0, 0 errores                                                                                                                                           |
| `pnpm --dir el-templo-api lint:tenant`                                                    | `DISCREPANCIAS: 0` (accesos cubiertos por exenciones: 320; la línea de base decía 317, suman los tres fragmentos `tenant-safe` nuevos y no son discrepancias) |
| `tsc --noEmit -p tsconfig.test-check.json` (8 GB, `timeout 500`)                          | terminó con salida 2: 639 líneas, 263 con `error TS` = línea de base. Cero líneas de `olimpo`, `attendance/service`, `movement-labels` o `ledger-references`  |
| `prettier --check` de los 9 archivos                                                      | todos con estilo Prettier                                                                                                                                     |
| `grep -vE '^\s*(//\|\*\|/\*)' attendance/service.ts \| grep -c '"attendance_reversal"'`   | 0                                                                                                                                                             |
| `grep -n CONVERT_TZ olimpo-week.ts`                                                       | sin líneas (el comentario dice "sin conversión de zona en SQL")                                                                                               |
| Palabra prohibida en los archivos nuevos                                                  | 0 coincidencias                                                                                                                                               |

No se tocaron tests de integración, `src/db/`, la app ni el admin (`git diff --stat 6a0da2c9c HEAD`: 9 archivos, todos en `el-templo-api/src/modules/{aura,attendance}` y `el-templo-api/test/unit`). `vue-tsc` no aplica: no se tocó la app ni el admin.

## Mutaciones (copia al scratchpad antes, restaurada con `cp` y verificada con `cmp`)

| #   | Mutación                                        | Resultado                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) | sumar `"profile_photo"` a `OLIMPO_WEEK_SOURCES` | mordió: fallan "es exactamente el conjunto decidido" y "adentro + afuera = todos los valores del ENUM"                                                                                                                                               |
| (b) | nombre de la 2.ª tabla de 19 caracteres         | 1.er intento con `"Aura recibida hoy."` (18 caracteres: no cruzaba el tope) solo rompió el caso de textos exactos; repetida con `"Aura recibida (hoy)"` (19): mordieron "cada nombre mide 18 caracteres o menos" y "los textos son los del contrato" |
| (c) | `to = from + 7*24 h` en ms                      | mordió: fallan los dos casos de cambio de hora (167 h de marzo y 169 h de octubre). El caso "no se pisan" no muerde esa mutación (en la semana anterior no hay cambio de hora): lo cubren los dos de arriba                                          |
| (d) | puestos seguidos 1, 1, 2                        | mordió 4: D-07, ejemplo del UI-SPEC, puesto propio fuera de los 10 y `olimpoTopRanks` del ejemplo                                                                                                                                                    |
| (e) | `aura > 0` → `aura >= 0`                        | mordió 2: D-04 y `olimpoTopRanks` sin 0                                                                                                                                                                                                              |
| (f) | quitar `lastAt` y `lastId` del orden            | mordió 2: los dos casos D-14b (el caso de "no depende del orden de llegada" no muerde porque cae a `userId`, esperado)                                                                                                                               |
| (g) | `cut` sin filtrar por misma Aura                | mordió 2: "undécimo de menos Aura" y "puesto lejano"                                                                                                                                                                                                 |

(d) a (g) se corrieron cada una por separado, sobre líneas distintas. Todas mordieron a la primera; el archivo quedó idéntico a su copia.

## Deviaciones del plan

1. **Test del SQL renderizado (agregado).** El plan pedía solo "el filtro devuelve un objeto `SQL`". Agregué dos casos que renderizan el fragmento con `MySqlDialect().sqlToQuery` y comparan los parámetros: `semana` = los 8 tipos + `"attendance_reversal"` con `<=>`; `recibida` = solo `aura_gift` y `aura_gift_void` (sin `aura_gift_giver`). Así una mutación del filtro de `recibida` o de la reversa muerde ya en este plan, y no recién en el plan 03 con base. Evidencia: `olimpo-tables.test.ts`, describe "el SQL de cada filtro".
2. **Caso del cambio de hora de otoño (agregado), con la fecha corregida.** Además del caso de marzo del plan, agregué la semana de 169 horas de Madrid. Mi primera versión usaba el 26/10/2026 y falló: el cambio de hora fue el domingo 25/10, así que esa semana ya es normal. La semana del cambio es la del lunes 19/10 (`from` 2026-10-18T22:00Z, `to` 2026-10-25T23:00Z). El error era del test, no de `olimpo-week.ts`.
3. **Sin `any`.** `or(...)`/`and(...)` de Drizzle tipan su retorno como `SQL | undefined`; se afirma `as SQL` (no se usa `any`).
4. **Comprobación de rama de worktree.** La rama es `feat/comunidad-2` (la que pide el orquestador), no `worktree-agent-*`; se verificó que HEAD no estaba en una rama protegida ni detached.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas, accesos a archivos ni cambios de schema nuevos. T-221-03 (mitigado: lista cerrada + test contra el ENUM), T-221-06 (mitigado: criterio determinista probado), T-221-04 y T-221-05 aceptados como en el plan.

## Para el orquestador

- El plan 03 puede construir `weeklyAuraTotals` sobre `table.filter()`: los dos filtros se combinan SIEMPRE con `tenantWhere(schema.auraTransactions, ctx)` en el `.where(...)`. Los fragmentos llevan la exención `tenant-safe` (`lint:tenant` sigue en 0).
- `olimpoWeekWindow(tz, now, key)` devuelve `from` (incluido) y `to` (excluido) como `Date`: pasarlos tal cual a `gte`/`lt` sobre `created_at`, sin `NOW()` ni `CONVERT_TZ`.
- `rankOlimpo` ya descarta `aura <= 0`: el plan 04 puede pasarle todas las entradas; las que no estén en el Olimpo se filtran antes por la intersección con `olimpoMemberRows` (compuerta de privacidad), no acá. `lastAt` va en ms (`Date.getTime()`), `lastId` es el `MAX(id)` de la consulta.
- `OlimpoBoard.me` es `null` si quien mira no tiene puesto (0 o menos, o no figura): el plan 04 decide qué dibuja en ese caso.
- Dato para Franco: T-221-04 (farmeo de puestos por regalos entre amigos) sigue frenado solo por `GIFT_WEEKLY_CAP = 2`.
- Rojos previos sin tocar: `gifts-push` (7), `gift-eligibility` (1), `level-display` de la app (2). No se corrió ningún test de integración en este plan.
- Los archivos temporales (copias de mutación y salida de `tsconfig.test-check.json`) quedaron en el scratchpad de la sesión, no en el repo.

## Self-Check: PASSED

- Existen los 7 archivos nuevos y los 2 modificados (`git diff --stat 6a0da2c9c HEAD`: 9 archivos).
- Existen en `feat/comunidad-2` los commits `ca1f996ad`, `1a6320b76` y `543cd8b62`.
- `git status --short` sin cambios míos pendientes antes de commitear este SUMMARY; las siete mutaciones restauradas (`cmp` idéntico).
