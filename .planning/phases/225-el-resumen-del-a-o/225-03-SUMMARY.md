---
phase: 225-el-resumen-del-a-o
plan: 03
subsystem: api
tags: [share, year-summary, aura, piece-kinds]
requires: [225-02]
provides:
  - tipo de pieza `year` (ref = 2026*10+n) registrado
  - PieceKindDefinition.awardsAura
  - SHARE_PIECE_AURA.year = 2
affects: [225-04, 225-06]
key-files:
  created:
    - el-templo-api/src/modules/share/year-piece.ts
    - el-templo-api/test/share/year-events.test.ts
  modified:
    - el-templo-api/src/modules/share/piece-kinds.ts
    - el-templo-api/src/modules/share/service.ts
    - el-templo-api/src/modules/share/types.ts
    - el-templo-api/src/modules/aura/amounts.ts
    - el-templo-api/test/unit/share-piece-kinds.test.ts
    - el-templo-api/test/share/events.test.ts
metrics:
  tasks: 2
  files: 8
---

# Phase 225 Plan 03: Piezas del año con Aura por tarjeta Summary

El servidor reconoce `year` con una pieza por tarjeta (`20261` a `20265`) y la entrada (`20260`): cada tarjeta suma +2 de Aura la primera vez que se comparte, la entrada no suma, y una tarjeta que el alumno no tiene da 400.

## Qué se hizo

- `year-piece.ts`: `registerYearPiece()` registra `year` con `ledgerDescription` «Compartiste tu resumen del año», `awardsAura: (ref) => ref % 10 !== 0` y `validateRef`:
  - `ref` entero, `floor(ref/10) === 2026` y `ref % 10` entre 0 y 5; si no, false.
  - `20260` válido sin más (la elegibilidad de adulto la garantiza el servicio).
  - `20261..20265`: `loadYearSummary(db, ctx, userId, await branchToday(...))` y exige que exista una tarjeta con ese `ref`. No reimplementa ninguna regla: la fuente es `buildYearSummary`, la misma que la ruta.
- `PieceKindDefinition.awardsAura?` (opcional). En `service.ts` los dos usos del monto (oferta de `getShareContext` y crédito de `recordShareEvent`) pasan a `def.awardsAura?.(ref) === false ? null : pieceAuraAmount(def.kind)`. `pieceAuraAmount` no cambió de firma.
- `SHARE_PIECE_AURA.year = 2` con el comentario actualizado (D-15). `types.ts`: comentario de `year`.
- Tests: unit actualizado y corrido; integración nueva `year-events.test.ts` (11 casos, NO corrida, para CI).

## Cómo quedó el registro

Función `registerYearPiece()` llamada al pie de `piece-kinds.ts` (el fallback que preveía el plan). Motivo: `year-piece.ts` importa `registerPieceKind` de `piece-kinds.ts` y `piece-kinds.ts` importa `year-piece.ts`. Un registro en el cuerpo del módulo cae en el ciclo (la constante `registry` aún está en TDZ si el primer import es `piece-kinds`). Con la función, el ciclo es inofensivo: `year-piece` no ejecuta nada al cargarse. Nadie debe importar `year-piece.ts` directamente salvo `piece-kinds.ts`.

## Verificación

| Chequeo | Resultado |
|---|---|
| `check.sh api` | `api total 5 nuevos 0` |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0` |
| `prettier --check` de lo tocado | limpio (pre-commit también) |
| Unit `share-piece-kinds` | 11 de 11 en verde, sin `vi.mock` (el import completo de `year-piece` -> `year-summary` carga bien en local) |
| Unit `share-piece-kinds` + `share-splash-providers` + `share-url` + `public-invitation-rules` | 52 de 52 en verde |
| Typecheck acotado de `year-events.test.ts`, `events.test.ts`, `share-piece-kinds.test.ts` y `src/**` | solo los errores ajenos conocidos (`src/app.ts`, `photo-reencode.ts`, `per-user-rate-limit.ts`, `test/helpers.ts`); 0 en mis archivos |
| Integración (`year-events.test.ts`, `events.test.ts`) | NO corrida (necesita MySQL; queda para CI) |

## Los 4 tests que cambiaban

- `share-piece-kinds.test.ts` `:33` (year no registrado): ahora afirma que `year` SÍ está registrado y que `week`, `month`, `achievement` y un inventado no.
- `:86` y `:92` (monto null): `pieceAuraAmount("year") === 2` y `SHARE_PIECE_AURA.year === 2`. Más casos nuevos de `awardsAura` (20260 false, 20261..20265 true), refs mal formados sin tocar la base y `invite` sin `awardsAura`.
- `events.test.ts` `:369`: leído, `year`/`ref:1` sigue en 400 (el año no coincide). Solo se aclaró el comentario. Es integración: no se corrió.

## Conteos

Sin cambios: `ENTRADAS_BASELINE` 657, `GYM_OWNED_TABLES` 148, `schemaTables` 153. No hay rutas, tablas ni migraciones nuevas.

## Supuestos

1. `validateRef` para `20260` devuelve true sin consultar nada, como pedía el plan (la entrada existe para todo alumno elegible, también con la bienvenida de menos de 10 sesiones). Un alumno con 4 sesiones puede compartir la entrada (sin Aura) y se prueba en el caso 9.
2. `Number.isInteger(ref)` se exige además del rango: `20261.5` se rechaza sin tocar la base.
3. El caso 3 del test de integración siembra 8 asistencias a las 18:00 para tener las tarjetas 2 y 5 con 12 sesiones y sin Aura ni antigüedad (la 5 sale por semanas más hora). Si CI mostrara que `preferredHour` pide otra cosa, solo ese caso necesita ajuste.

## Desvíos del plan

1. `types.ts` entró en `files_modified` (solo el comentario de `ref` de `year`).
2. `year-events.test.ts` repite tres ayudas de siembra de `year.test.ts` (sesiones, horario, asistencias) en vez de moverlas a `_helpers.ts`: tocar `year.test.ts` del plan 02 quedaba fuera del alcance. Candidato a limpiar si un plan posterior vuelve a necesitarlas.

## Sorpresas

Ninguna. El unit cargó `year-piece.ts` completo (con `year-summary.ts` y el schema) sin necesidad de mockear nada.

## Known Stubs

Ninguno.

## Commits

- `ac6762e71` feat(225-03): piezas del año con +2 de Aura por tarjeta
- `02f5c370f` test(225-03): Aura por tarjeta del año y tests que cambian

## Self-Check: PASSED

- `el-templo-api/src/modules/share/year-piece.ts` y `el-templo-api/test/share/year-events.test.ts`: existen
- commits `ac6762e71` y `02f5c370f` presentes en `feat/compartir-logros`
