---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 02
subsystem: api
tags: [migration, tenancy, olimpo, schema]
requires: ["226-01"]
provides:
  - "tabla olimpo_podiums (mig 0387) con schema Drizzle olimpoPodiums y tipo OlimpoPodiumRow"
  - "olimpo_podiums strict en TENANT_STRICT_MODULES.olimpo"
affects: [226-03, 226-05]
key-files:
  created:
    - el-templo-api/src/db/migrations/0387_olimpo_podiums.sql
    - el-templo-api/src/db/schema/olimpo-podiums.ts
    - el-templo-api/test/migrations/0387-olimpo-podiums.test.ts
  modified:
    - el-templo-api/src/db/schema/index.ts
    - el-templo-api/src/db/tenant-tables.ts
    - el-templo-api/test/db/tenant-tables.test.ts
    - el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts
    - el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts
    - el-templo-api/test/helpers.ts
    - el-templo-api/test/fixtures/second-tenant.ts
key-decisions:
  - "period_kind varchar(5) y no enum; podium_place y no rank (palabra reservada de MySQL 8)"
metrics:
  tasks: 3
  commits: 1
---

# Phase 226 Plan 02: Tabla olimpo_podiums Summary

Migración 0387 `olimpo_podiums` (una fila por alumno y período cerrado, UNIQUE `tenant_id, period_kind, period_start, user_id`, FK en cascada al alumno), con su schema, su test de migración y los seis lugares de tenancy, todo en UN commit.

## Commit

| Commit | Mensaje |
| ------ | ------- |
| `cf060d3be` | feat(226-02): tabla olimpo_podiums (mig 0387) y sus gates de tenancy |

Los diez archivos del plan están en ese único commit. Más el commit de este resumen.

## Task 1: 0387 libre

- Último número en `origin/master`: 0382. En `origin/staging`: 0382. En este worktree: 0386 (`0386_invitations_piece.sql`).
- Ninguna rama remota ni worktree (`git worktree list`) tiene un archivo `0387_` ni otro `038[7-9]_` o `039*`. Se creó la 0387.
- Nota: el comando `<automated>` del plan compara `sort | tail -1` con `0386_...` y en este repo el último elemento del listado es la carpeta `meta`, así que ese literal daría falso fallo. Se verificó la propiedad con `grep -E '^[0-9]{4}_'` (0386 es la última migración).

## Los seis lugares de tenancy (mismo commit)

| # | Lugar | Archivo:línea | Cambio |
| - | ----- | ------------- | ------ |
| 1 | Lista y módulo strict | `src/db/tenant-tables.ts:192` (`GYM_OWNED_TABLES`, entre `office_topics` y `onboarding_analytics`) y `:745` (`olimpo: ["olimpo_podiums"]`) | tabla nueva |
| 2 | Conteos y módulos declarados | `test/db/tenant-tables.test.ts:163` (`GYM_OWNED_TABLES.length` 148 -> 149), `:168` (`schemaTables.size` 153 -> 154), `:501` (`MODULOS_DECLARADOS` suma `olimpo`), comentario fechado `:162` | |
| 3 | `gymOwnedChecked` | `test/migrations/0192-0195-tenant-columns.test.ts:208` (148 -> 149), comentario fechado `:207` | |
| 4 | Contrato de uniques | `test/migrations/0196-tenant-unique-contracts.test.ts`: título del `it` `:616` (149 tablas), comentario `:664`, mensaje `:667` (y la lista «+ olimpo_podiums de la fase 226 mig 0387»), `toBe` `:672` | |
| 5 | Limpieza global de tests | `test/helpers.ts:259` `schema.olimpoPodiums` en `TABLES_TO_CLEAN`, justo después de `schema.sharePieces,` | |
| 6 | Limpieza del segundo gimnasio | `test/fixtures/second-tenant.ts:506` `DELETE FROM olimpo_podiums WHERE tenant_id = ${TENANT_DOS}`, junto a `share_pieces` | |

Búsqueda previa al commit sobre `el-templo-api/test` de `gymOwnedChecked`, `MODULOS_DECLARADOS`, `GYM_OWNED_TABLES.length`, `schemaTables.size`, `148`, `153`: las apariciones que quedan con 148/153 son comentarios históricos fechados de las líneas anteriores («146 -> 148, 151 -> 153», «= 148») que documentan el paso anterior y se conservan; todo número vivo (`toBe`, título, mensaje) quedó en 149/154. Ninguna otra aparición de «148 tablas» ni conteos fijos de tablas en otros tests.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| Guardas del SQL (sin `;` en comentarios, sin `INSERT`/`UPDATE`, `rank` = 0, un único `CREATE TABLE`) | OK |
| Greps de los seis lugares (bloque `<automated>` de la Task 3) | OK |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0`, `tenant-lint-allowlist.json` sin cambios |
| `check.sh api` | `api total 5 nuevos 0` |
| Prettier (archivos tocados) | sin cambios pendientes |
| Tests de integración y de migración | NO corridos (necesitan MySQL): escritos para CI |

El test de migración (`0387-olimpo-podiums.test.ts`, 11 `it`) cubre: tabla, columnas con tipo/nulabilidad/default (`tinyint unsigned`, `varchar(5)`, `date`), ausencia de columna `rank`, UNIQUE de cuatro columnas en orden, índice por alumno, FKs (users CASCADE, tenant y branch sin cascada), duplicado `ER_DUP_ENTRY` con una sola fila restante, semana y mes con el mismo alumno conviven, borrar el alumno borra sus podios, y dos guardas estáticas del SQL.

## Supuestos

- La FK a `branches` no lleva cascada (como pide el plan); el schema usa `references(() => branches.id)`.
- `NewOlimpoPodiumRow` se exporta además de `OlimpoPodiumRow`, por si el plan 03 inserta tipado.
- El test de cascada borra el alumno con un `DELETE` crudo con comentario `tenant-safe` y `tenant_id = 1`, el mismo recurso que usa `cleanAllTestData`.
- La clave de `TENANT_STRICT_MODULES` es `olimpo` (como dice el plan), aunque la lógica del Olimpo viva en `modules/aura`.

## Deviations from Plan

None - plan executed exactly as written (salvo la nota del comando `tail -1` de la Task 1, que no cambia el resultado).

## Bugs o sorpresas

Ninguno. El comentario del SQL evita las palabras `INSERT`, `UPDATE` y `rank` para que las guardas por texto no den falsos positivos.

## Known Stubs

Ninguno. La tabla queda vacía a propósito (D-08); la llena el cierre de podios del plan 03.

## Self-Check: PASSED

Los diez archivos del commit `cf060d3be` existen y están commiteados.
