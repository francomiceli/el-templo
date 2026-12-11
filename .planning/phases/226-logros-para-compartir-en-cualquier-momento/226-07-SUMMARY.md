---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 07
subsystem: api
tags: [share, achievements, piece-kind, aura, import-gate, tdd]
requires: ["226-01", "226-05", "226-06"]
provides:
  - "achievement-piece.ts: registerAchievementPiece con validateRef sobre loadAchievementFacts (solo escalón actual o podio propio)"
  - "SHARE_PIECE_AURA.achievement = 2 (D-18); la invitación sigue sin sumar (D-19)"
affects: [226-08, 226-09]
key-files:
  created:
    - el-templo-api/src/modules/share/achievement-piece.ts
    - el-templo-api/test/unit/share-achievement-piece.test.ts
    - el-templo-api/test/share/achievement-events.test.ts
  modified:
    - el-templo-api/src/modules/share/piece-kinds.ts
    - el-templo-api/src/modules/aura/amounts.ts
    - el-templo-api/test/unit/share-piece-kinds.test.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
    - el-templo-api/test/share/events.test.ts
key-decisions:
  - "validateRef descarta con parseAchievementRef un ref mal formado ANTES de leer la base, y después usa isShareableAchievementRef: la misma regla que la ruta"
  - "El registro se hace desde registerAchievementPiece() al pie de piece-kinds.ts, después de registerYearPiece(), sin efecto de importación"
metrics:
  tasks: 2
  commits: 4
---

# Phase 226 Plan 07: Pieza `achievement` y +2 de Aura Summary

El tipo de pieza `achievement` está registrado. El servidor acepta compartir una hazaña solo si el `ref` es el escalón ACTUAL de antigüedad, sesiones o especiales, o un podio guardado del propio alumno. Cada `ref` válido suma +2 de Aura una sola vez, con el mecanismo de la 223 (`recordShareEvent`, sin cambios).

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `006ce88c1` | test(226-07): achievement registrado y con +2 (rojo) |
| `eda1d725b` | feat(226-07): pieza achievement con su validador y +2 de Aura |
| `377e3e730` | test(226-07): integración de compartir una hazaña (corre en CI) |

Más el commit de este resumen.

## Qué se hizo

- `achievement-piece.ts`: `registerAchievementPiece()` con `ledgerDescription` «Compartiste una hazaña», sin `awardsAura` (todo ref válido suma). `validateRef`: `parseAchievementRef` (sin tocar la base) y luego `loadAchievementFacts` + `isShareableAchievementRef(ref, facts.medals, facts.podiums)`. Sus únicos imports de valor son `./achievement-rules`, `./achievement-summary` y `./piece-kinds`. Cabecera con T-223-10, D-16 (por qué solo el escalón actual) y el motivo de no importar `service.ts`.
- `piece-kinds.ts`: import y `registerAchievementPiece();` al pie, después de `registerYearPiece()`, con comentario del ciclo; cabecera actualizada.
- `amounts.ts`: `achievement: 2` y comentario («Fase 226, D-18…, D-19»).
- `share-achievement-imports.test.ts`: `modules/share/achievement-piece.ts` en `SHARE_ENTRIES`.
- `share-piece-kinds.test.ts`: solo las líneas nombradas (el `it` de no registrados, un `it` nuevo de `achievement` registrado con `db` que lanza si se lo usa, y el de `pieceAuraAmount`/`toEqual`).
- `events.test.ts`: solo el comentario de `:369`.
- `share-achievement-piece.test.ts` (nuevo, no estaba en el plan): 6 unit del validador con `loadAchievementFacts` simulado y hechos armados con las reglas reales.
- `achievement-events.test.ts` (nuevo): 16 `it` (casos 1 a 15 del plan, más 15b), para CI.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| Unit del share (`share-piece-kinds`, `share-splash-providers`, `share-year-splash`, `share-achievement-rules`, `share-achievement-imports`, `share-achievement-piece`) | 6 archivos, 145 tests en verde |
| `share-year-splash.test.ts` y `share-splash-providers.test.ts` | sin ningún cambio (`git diff 2a40e1954` vacío) y en verde local sin `vi.mock` nuevo de `sharp` ni del Olimpo |
| Gate de importaciones | 11 tests en verde con `achievement-piece.ts` en `SHARE_ENTRIES` |
| `check.sh api` | `api total 5 nuevos 0` |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0` |
| `tsc -p tsconfig.test-check.json` (heap 8 GB) | 0 errores en mis archivos de test y de código (el único resultado del grep es el TS2835 ya existente de `share-year-splash.test.ts:80`, un `import()` dinámico que no es mío) |
| Prettier (archivos tocados) | limpio |
| `git diff 2a40e1954` de `service.ts`, `splash-providers.ts`, `types.ts` | vacío; `schemas.ts` solo con lo del plan 06 |
| Test de integración | NO corrido local: corre en CI |
| `grep -c "^\s*it("` en `achievement-events.test.ts` / ids literales | 16 / 0 |

RED verificado: antes de implementar fallaban 2 tests (el `it` de `achievement` registrado y el de `pieceAuraAmount`).

## Mutaciones (después de commitear; deshechas con `git checkout --` sobre archivos sin otros cambios; árbol limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) `achievement-summary.ts` importa `readUserPodiums` de `../aura/olimpo-podiums` | El gate (`achievement-summary.ts no llega a notificaciones…`, `achievement-piece.ts … no llega al cierre de podios` y `solo jobs/notification-cron.ts importa olimpo-podiums`) y TAMBIÉN los tres tests locales del share: `share-piece-kinds` y `share-splash-providers` ni cargan, y `share-year-splash` falla 4 casos. Total: 4 archivos, 7 tests. |
| (b) `validateRef` acepta cualquier ref bien formado (sin `isShareableAchievementRef`) | 4 tests del validador (escalón viejo, escalón que no tiene, especiales y antigüedad, podio de otro) |
| (c) sin `parseAchievementRef` previo | el `it` «un ref mal formado no lee los hechos» y el de `share-piece-kinds` con el `db` que lanza |
| (d) comentar `registerAchievementPiece();` | 7 tests (los 6 del validador y el de registro) |

El filtro de gimnasio y de alumno, el `COUNT(DISTINCT)` y la inclusión del estreno no se prueban con el `fakeDb`: quedan cubiertos por la integración (casos 3, 8 y 15/15b) y por la de la ruta (plan 06), en CI.

## Caso 7 de la integración del plan 06

`achievements.test.ts` (7) compara `auraPerShare` con `SHARE_PIECE_AURA.achievement` con la gamificación prendida y con `null` apagada. Al pasar la constante a 2 ahora SÍ distingue ambos lados (2 contra `null`), y sigue siendo correcto sin tocarlo. En el unit del plan 05 el `vi.mock` que fija la constante en 2 queda redundante pero inofensivo (el comentario «hoy es null» quedó viejo; ese archivo no es de este plan y no se editó).

## Supuestos

- Un alumno inexistente o de otro gimnasio no valida ningún ref (`loadAchievementFacts` devuelve null → false).
- Con la gamificación apagada los podios no cuentan (así los entrega `loadAchievementFacts`): un ref de podio da 400 y los de escalón siguen siendo válidos y dan `auraAwarded` 0 (caso 11 lo prueba con un ref de sesiones).
- Caso 15b siembra a propósito sesiones con `tenant_id` del gimnasio 2 para un alumno del gimnasio 1 (estado artificial, `completed_sessions` solo tiene FK simple a `users`): atrapa una consulta sin `tenantWhere`. Si en CI chocara una restricción, es el único punto a revisar.
- Caso 14 llama `weeklyAuraTotals` con `OLIMPO_TABLES` `semana` y `mes` (las mismas tablas de la pantalla) en vez de `getBoard`, que exige más armado.

## Deviations from Plan

### Agregado fuera de `files_modified`

**1. [Rule 2 - cobertura] Unit del validador**
- **Found during:** Task 1
- **Issue:** la decisión de `validateRef` (escalón actual, podio propio, alumno inexistente) solo se probaba en integración (CI) y no había forma de que una mutación local la matara.
- **Fix:** `test/unit/share-achievement-piece.test.ts`, 6 tests con los hechos simulados.
- **Commit:** `eda1d725b`

El resto, como estaba en el plan. El `it` del plan de «refs mal formados con un `db` falso que lanza» quedó en `share-piece-kinds.test.ts` (con un `Proxy` que lanza) y el mismo chequeo con `loadAchievementFacts` espiado está en el test nuevo.

## Bugs o sorpresas

Ninguno. Registrar `achievement` no arrastra `sharp` ni nada pesado: lo confirma el gate transitivo y los tres tests locales del share en verde.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan: no hay rutas ni tablas nuevas; el `ref` sigue validándose del lado del servidor con el alumno del token.

## Self-Check: PASSED

Archivos y commits verificados (`006ce88c1`, `eda1d725b`, `377e3e730`).
