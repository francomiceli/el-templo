---
phase: 225-el-resumen-del-a-o
plan: 13
subsystem: api
tags: [share, year-summary, percent, cache, tenancy]
requires: [225-01, 225-02]
provides:
  - YEAR_PERCENT_RULES, topPercentBucket, mainBranchOf, buildTrainingDistribution, yearPercentOf
  - fetchTrainingRows, createDistributionCache, loadTrainingDistribution, resetTrainingDistributionCache
  - year-db.ts (DbInstance, toNumber), YEAR_FIRST_DAY/YEAR_LAST_DAY/YEAR_FROM/YEAR_TO en year-summary-rules
affects: [225-14, 225-15, 225-16]
key-files:
  created:
    - el-templo-api/src/modules/share/year-percent-rules.ts
    - el-templo-api/src/modules/share/year-percent.ts
    - el-templo-api/src/modules/share/year-db.ts
    - el-templo-api/test/unit/share-year-percent-rules.test.ts
    - el-templo-api/test/unit/share-year-percent.test.ts
  modified:
    - el-templo-api/src/modules/share/year-summary-rules.ts
    - el-templo-api/src/modules/share/year-summary.ts
metrics:
  tasks: 2
  files: 7
---

# Phase 225 Plan 13: Porcentaje que más entrenó (API sin cablear) Summary

Reglas puras del escalón (aritmética entera, hacia arriba, empates en contra) más la lectura de la distribución de días del gimnasio con una caché por gimnasio de 10 minutos y reloj inyectable. Sin migración; el plan 15 lo cablea al resumen.

## Qué se hizo

- Refactor previo: la ventana del año (`YEAR_FIRST_DAY`, `YEAR_LAST_DAY`, `YEAR_FROM`, `YEAR_TO`) vive en `year-summary-rules.ts`; `DbInstance` y `toNumber` en el archivo hoja `year-db.ts`; `year-summary.ts` los importa (cambio mecánico, ninguna consulta tocada).
- `year-percent-rules.ts`: `YEAR_PERCENT_RULES`, `topPercentBucket` (menor escalón con `count * 100 <= escalón * población`), `mainBranchOf` (más días, empate id menor), `buildTrainingDistribution`, `yearPercentOf` (gimnasio de una sola sede: `all` null; mínimos de 30 personas; ambas null → null).
- `year-percent.ts`: `fetchTrainingRows` (dos consultas agregadas con `tenantWhere` en `attendance` y en `branches`, sedes físicas, `COALESCE(public_name, name)`), `createDistributionCache` (clave `ctx.tenantId`, promesa compartida, TTL por reloj inyectado, borrado por identidad de promesa), `loadTrainingDistribution` y `resetTrainingDistributionCache`.

## Commits

- `2d79c98d1` test(225-13): reglas del porcentaje (rojo)
- `515b4b61c` feat(225-13): reglas puras del porcentaje que más entrenó
- `d7b0da815` refactor(225-13): ventana del año y tipos de base compartidos
- `89de9cb41` test(225-13): caché de la distribución (rojo)
- `cfc9f8c71` feat(225-13): distribución de días del gimnasio con caché

## Verificación

- Unit: `share-year-percent-rules` 33 tests, `share-year-percent` 8 tests; junto con `share-year-summary-rules` (55), `share-piece-kinds` (11) y `share-year-splash` (11): 118 en verde. Tras el refactor (antes de la caché) los 4 archivos de share existentes (rules, piece-kinds, year-splash, splash-providers): 87 en verde.
- `check.sh api`: `api total 5 nuevos 0` (después del refactor y después de la caché).
- `prettier --check` limpio en los 7 archivos tocados.
- `pnpm lint:tenant`: código 0, `DISCREPANCIAS: 0`.
- `grep -c tenantWhere year-percent.ts` = 6. `year-summary.ts` ya no declara `toNumber` ni `DbInstance` (la única coincidencia del grep del plan es la línea de import).
- Tests de integración de la API: no corridos (CI). Los de share (`test/share/year.test.ts`) importan solo por HTTP; el refactor no cambió consultas.

## Mutation testing (no commiteado, revertido)

Reglas:
- (a) `<=` por `<` en el escalón: 5 tests caen (redondea hacia arriba, borde exacto, mitad justa, aritmética entera, solo all).
- (b) `>` en vez de `>=` (empates a favor): 14 tests caen (incluye empates en contra y población toda empatada).
- (c) quitar la regla de una sola sede: cae «gimnasio de una sola sede: branch con el nombre y all null».

Caché:
- Borrar siempre (sin comparar identidad): cae «un fallo viejo que llega tarde no borra la entrada nueva».
- Clave fija en vez de `ctx.tenantId`: caen «gimnasios distintos no comparten entrada» y «un fetch que falla ... no queda guardado».

## Supuestos

- Sede principal y días del alumno: sin sede principal (alumno con días pero sin filas de sede, no ocurre por el join de asistencia) queda solo en `all`.
- `topPercentBucket` acepta `mine` fraccionario (se ubica por conteo); no hay redondeo del lado del llamador.
- La caché no trata `ctx.tenantId` nulo: `TenantContext.tenantId` ya es `number` por tipo y todo llamador pasó por `assertTenant`.

## Deviations from Plan

None - plan executed exactly as written. (Los helpers y casos del test se ajustaron al escribirlos: corregí a mano tres expectativas de la primera versión del test, p. ej. «sede de exactamente 30 personas» da escalón 5, no 4, y «alumno sin sede principal» da 3, no 1, que son los valores aritméticamente correctos.)

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: las dos consultas son nuevas pero van con `tenantWhere`; ruta aún sin cablear (plan 15).

## Self-Check: PASSED

Archivos y commits verificados con `git log` y `ls`.
