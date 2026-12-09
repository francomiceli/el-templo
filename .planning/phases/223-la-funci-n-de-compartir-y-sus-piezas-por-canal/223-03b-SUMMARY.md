---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 03b
subsystem: api
tags: [share, aura, piece-kinds]
requires: [223-03]
provides:
  - registro de tipos de pieza con validador del ref (solo `invite` registrado)
  - SHARE_PIECE_AURA por tipo (semana 2, mes 2, el resto null)
  - texto del movimiento de Aura por compartir (`share_piece`)
affects: [223-06, 225, 226, 227]
tech-stack:
  added: []
  patterns: [registro con función de des-registro, monto del servidor aparte de AURA_AMOUNTS]
key-files:
  created:
    - el-templo-api/src/modules/share/types.ts
    - el-templo-api/src/modules/share/rules.ts
    - el-templo-api/src/modules/share/piece-kinds.ts
    - el-templo-api/test/unit/share-piece-kinds.test.ts
  modified:
    - el-templo-api/src/modules/aura/amounts.ts
    - el-templo-api/src/modules/aura/movement-labels.ts
    - el-templo-api/test/unit/aura-movement-labels.test.ts
decisions:
  - "Aura por compartir = manual_adjustment + reference_type share_piece (reference_id = id de share_pieces): no cuenta en el Olimpo de la semana, sí como Aura ganada"
  - "SHARE_PIECE_AURA es un export aparte de AURA_AMOUNTS: no se tocan los espejos de la app y el admin"
metrics:
  tasks: 2
  commits: 2
completed: 2026-12-09
requirements: [D-22, D-23]
---

# Phase 223 Plan 03b: tipos de pieza y montos de Aura Summary

Registro de tipos de pieza que solo conoce `invite` (ref 0), tabla `SHARE_PIECE_AURA` con +2 la semana y +2 el mes (sin monto invitación, año y logros) y la rama `share_piece` de `auraMovementLabel`.

## Commits

- `cff588fde` feat(223-03b): montos de Aura por tipo de pieza y texto del Aura por compartir
- `bb82b369c` feat(223-03b): registro de tipos de pieza con validación del ref

## Verificación

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`
- Tests unitarios puros corridos (`vitest.config.unit.ts`): `aura-movement-labels` (24), `aura-amounts-sync` (4), `share-piece-kinds` (7), todos verdes.
- Prettier limpio en todos los archivos tocados.
- `olimpo-tables.ts`, `olimpo-breakdown.ts`, `celebration-inbox.ts` y los espejos de montos de app/admin sin cambios.

## Deviations from Plan

- `pnpm typecheck:tests` no se corrió (se queda sin memoria, regla de la fase); los dos tests tocados son unitarios puros y `check.sh api` da `nuevos 0`.
- Trailer de commit: `Co-Authored-By: Claude Sonnet 5.5` (el modelo real) en vez de "Fable 5.2" de las reglas.
- No hubo migraciones: la próxima libre sigue siendo 0384. Los conteos de tenancy no se movieron.

## Garantías que NO son de este plan (van en 223-06)

El pedido pidió atención especial a: acreditar Aura UNA sola vez por pieza (con garantía en la base y test de dos pedidos concurrentes), validar que el par (tipo, ref) sea real y del alumno, y que un menor de 18 no tenga piezas ni Aura. Este plan no tiene rutas ni servicio de acreditación (el plan lo dice: "Sin rutas todavía (plan 06)"), así que eso queda para el 223-06, que ya lo lista en sus tests (concurrencia con `Promise.all`, menor 403, referencia inventada). Lo que este plan deja listo para eso:

- `getPieceKind` devuelve null para todo tipo sin validador: 06 debe responder 400.
- `validateRef(db, ctx, userId, ref)` recibe el `userId`, para que cada tipo compruebe que el ref es del alumno.
- Montos solo en el servidor; `invite` es null (la invitación no suma Aura).
- Nota para 06: `share_pieces` tiene una fila por alumno y pieza (unique), pero el crédito de Aura necesita su propia garantía de una vez (por ejemplo el UPDATE condicional sobre una columna de la fila `share_pieces` o una clave única en el libro), no solo una lectura previa.

## Known Stubs

Ninguno. `week` y `month` tienen monto pero no validador a propósito (los registran las fases 225 y 226).

## Issues / Riesgos

- `registerPieceKind` es un `Map` de módulo: en los tests de integración de 06, quien registre un tipo falso debe llamar a la función que lo quita en `afterAll`.

## Self-Check: PASSED

- Archivos creados existen; commits `cff588fde` y `bb82b369c` presentes.
