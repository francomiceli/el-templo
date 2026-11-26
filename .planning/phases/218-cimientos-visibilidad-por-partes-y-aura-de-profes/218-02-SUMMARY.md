---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 02
subsystem: api
tags: [migracion, member_profiles, visibilidad, olimpo, backfill]
requires: ["218-01"]
provides:
  - "columnas member_profiles.community_general y community_olimpo (TINYINT(1) NULL, sin default)"
  - "backfill D-08: los que se ocultaron quedan con general y Olimpo apagados, community_visible se conserva en 0"
affects: [218-05, fase-221]
key-files:
  created:
    - el-templo-api/src/db/migrations/0363_member_profiles_community_parts.sql
    - el-templo-api/test/migrations/0363-member-profiles-community-parts.test.ts
  modified:
    - el-templo-api/src/db/schema/member-profiles.ts
decisions:
  - "Sin decisiones de producto propias: se implementó lo que fija el plan."
metrics:
  tasks: 2
  completed: 2026-11-26
requirements: [VIS-04, VIS-01]
---

# Phase 218 Plan 02: Migración 0363 (interruptor general y Olimpo) Summary

Dos columnas nullable en `member_profiles` (`community_general`, `community_olimpo`) y un backfill que apaga general y Olimpo de quienes se habían ocultado sin tocar su `community_visible = 0`, de modo que el código anterior (entre migrar y reiniciar, o tras un rollback) los sigue ocultando.

## Commits

- `c79cce1b5` feat(218-02): columnas del interruptor general y del Olimpo en member_profiles (mig 0363)
- `cae8cae62` test(218-02): migración 0363 (columnas, guard y backfill de D-08)

## Re-verificación del número (hecha antes de crear el archivo)

`git fetch origin` y luego:

| Lugar | Máximo visto |
| --- | --- |
| `origin/master` | 0362 (`0362_user_sepa_details_stop_from.sql`) |
| `origin/staging` | 0362 |
| worktree `et-comunidad-2` | 0362 |
| `et-bot-sp` y `et-192-tren` | nada en el rango 0360-0399 |

0363 estaba libre: no hubo cambio de número. No se corrió ninguna migración contra la base de desarrollo (ni `db:migrate`, ni `db:push`, ni `drizzle-kit`).

## Qué se hizo

**Tarea 1.** `member-profiles.ts` suma `communityGeneral: boolean("community_general")` y `communityOlimpo: boolean("community_olimpo")` (sin `.notNull()` ni default) con comentario de la fase 218, y el comentario de `communityVisible` pasa a decir que es la parte "quiénes van" cuya regla vive en `resolveCommunityVisibility`. El `.sql` (escrito a mano, sin acentos como el modelo 0347) tiene un `ALTER TABLE` de las dos columnas y un único `UPDATE ... SET community_general = 0, community_olimpo = 0 WHERE community_visible = 0 AND community_general IS NULL`. Schema y SQL en el mismo commit.

**Tarea 2.** Test con 6 `it(`: estructura en `INFORMATION_SCHEMA` (tinyint, nullable, sin default), guard estático (sin `;` en comentarios, sin `INSERT INTO`, sin `community_visible = NULL`, un solo `UPDATE`), D-08 con cuatro alumnos (se ocultó, se mostró, fila sin elección, sin fila), idempotencia, D-10 (Olimpo solo para quien se ocultó) y un caso extra: el backfill no pisa a quien ya tiene el general decidido. Corre el `UPDATE` real del archivo con `splitSqlStatements`, ids de `registerUser`.

## Verificación (acceptance_criteria)

| Criterio | Evidencia |
| --- | --- |
| Sin `;` en comentarios del SQL | `grep -E '^\s*--.*;'` sin salida |
| ADD COLUMN general / olimpo | `grep -c` = 1 y 1 |
| UPDATE exacto | `grep -c` = 1 |
| No borra la elección vieja | `grep -v '^\s*--' ... \| grep -c "community_visible = NULL"` = 0 |
| Sin INSERT | `grep -ci "insert into"` = 0 |
| Commit 1 con exactamente dos archivos | schema y `.sql` (2 files changed) |
| Parser del runner | `splitSqlStatements` sobre el archivo devuelve 2 sentencias (ALTER, UPDATE), verificado con `tsx` sin base |
| `it(` en el test | 8 coincidencias de `grep -c "it("` (6 tests más 2 apariciones de la palabra), `UPDATE MEMBER_PROFILES` presente, sin `userId: <número>` |
| API typecheck | `tsc --noEmit` = 0 |
| Gate de tenancy | `pnpm lint:tenant` = `DISCREPANCIAS: 0` |
| typecheck:tests | sin líneas para `0363-member-profiles` |
| Prettier | corrido sobre schema y test |

## Tests de integración: queda para CI

`timeout 600 npx vitest run test/migrations/0363-member-profiles-community-parts.test.ts` corrió UNA vez: `test/setup.ts` (`provisionWorkerDB`) agotó el hook de 120 s y los 6 tests quedaron "skipped". Igual que en la 214 y la 215. No se reintentó. Los 6 casos (incluidos los guards estáticos) quedan para CI.

## Deviations from Plan

Ninguna: el plan se ejecutó tal cual. Único ajuste de forma: el `UPDATE` va en una sola línea porque el criterio de aceptación lo busca con `grep` de la sentencia completa.

## Decisiones propias

Ninguna de producto. Extras de test: el caso "no pisa a quien ya decidió el general" y el borrado previo de perfiles de los 4 usuarios sembrados (el alta podría haber creado uno) para controlar el caso "sin fila".

## Known Stubs

Ninguno.

## Lecciones para los ejecutores siguientes

- Las columnas `communityGeneral` y `communityOlimpo` ya existen en el schema (`schema.memberProfiles`): el plan 05 las lee crudas (NULL = sin elegir) y las pasa a `planCommunityUpdate` / `resolveCommunityVisibility`.
- Los 6 alumnos ocultos quedan con las tres partes en 0 (general 0, `community_visible` 0, Olimpo 0). Los que se mostraron: `community_visible` 1, general y Olimpo NULL.
- Los tests de migración sobre `member_profiles` (tabla strict) leen con `tenantWhere(schema.memberProfiles, CTX)` y corren el SQL crudo con el comentario `/* tenant-safe: ... */` por delante (patrón de la 0359).
- `splitSqlStatements` se puede ejecutar sin base con `node_modules/.bin/tsx <script en el scratchpad>`: sirve para comprobar el parseo de una migración cuando `test/setup.ts` se cuelga.
- La shell del worktree rechaza `git` junto a `cd`/`;`/`for` en el mismo comando: un comando por llamada.

## Self-Check: PASSED

- `0363_member_profiles_community_parts.sql`, `member-profiles.ts` y el test existen.
- Commits `c79cce1b5` y `cae8cae62` presentes en el historial.
