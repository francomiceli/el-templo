---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 11
subsystem: app (el-templo-app), compartir
tags: [tanda, splash, pinia, puro, tdd]
requires: ["227-07", "227-08", "227-10"]
provides:
  - "splash-batch.ts: reglas puras del deslizamiento y de la vuelta de compartir"
  - "period-notice.ts: textos del aviso de semana y mes, contenido de la pieza"
  - "useAvisosStore.sharePieces (pieces ?? [piece])"
  - "useSharePieceStore.markShared / wasShared / sharedKeys"
affects: ["227-12", "227-13", "227-14"]
key-files:
  created:
    - el-templo-app/src/modules/share/splash-batch.ts
    - el-templo-app/src/modules/share/period-notice.ts
    - el-templo-app/src/modules/share/__tests__/splash-batch.test.ts
    - el-templo-app/src/modules/share/__tests__/period-notice.test.ts
  modified:
    - el-templo-app/src/modules/share/achievement-copy.ts
    - el-templo-app/src/stores/useAvisosStore.ts
    - el-templo-app/src/stores/useSharePieceStore.ts
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/stores/__tests__/avisos-store.test.ts
    - el-templo-app/src/stores/__tests__/share-piece-store.test.ts
    - el-templo-app/src/modules/share/__tests__/share-page-source.test.ts
decisions:
  - "La app lee la tanda con pieces ?? [piece]; pieces vacio tambien cae a [piece]"
  - "Titulo y bajada de semana/mes salen siempre de periodNoticeCopy, nunca de piece.title"
metrics:
  tests_nuevos: 35 (splash-batch 17, period-notice 18) + 9 en stores/fuente
---

# Fase 227 Plan 11: la tanda en la app, sin pantallas

La app ya sabe leer la tanda de avisos, deslizarla, volver de compartir y escribir los textos de semana y mes, todo con funciones puras probadas. Los componentes quedan para los planes 12 y 13.

## Qué se hizo

- `splash-batch.ts` (puro): `SWIPE_MIN_PX = 40`, `EDGE_RESISTANCE = 1/3`, `nextIndex`, `dragOffset`, `ReturnStep` (unión `{ reopen: false } | { reopen: true; index }`), `returnStep`, `batchLabel`, `BATCH_ARIA_LABEL`, `batchIdOf`.
- `period-notice.ts` (puro): `PeriodKind`, `PeriodItem`, `periodWindowOfRef`, `periodRangeText`, `periodNoticeCopy`, `periodPieceContent`, `periodPendingPiece`. Comentario de cabecera: el título del servidor es de respaldo; este es el que se ve.
- `achievement-copy.ts`: se exporta `periodText(kind, start, end)` y `podiumPeriodText` la llama (mismo resultado; `achievement-copy.test.ts` sin tocar, 46 tests en verde).
- `useAvisosStore`: `PromptResult` suma `pieces?`; nuevo computado `sharePieces` (`[]` si no es `share_piece`; `pieces` si es un arreglo con algo; si no `[piece]`). `sharePiece` se conserva.
- `useSharePieceStore`: `sharedKeys` (`kind:ref`), `markShared` (sin repetidos), `wasShared`; `clear()` no las borra, `reset()` sí.
- `SharePage.vue`: una sola línea nueva en `applyShareResult` (`if (piece) pieceStore.markShared(piece.key)`).

## Commits

| Commit | Mensaje |
| --- | --- |
| f20b8ed7a | test(227-11): reglas de la tanda y textos de semana y mes (rojo) |
| 4f9d1d798 | feat(227-11): reglas de la tanda y textos del aviso de semana y mes |
| fe615047a | test(227-11): tanda en el store y marca de compartido (rojo) |
| 5fda8a622 | feat(227-11): la app lee la tanda y anota lo compartido (D-05, D-08) |

## Verificaciones

- RED confirmado en ambos pares (los tests fallaban al importar / 9 tests rojos).
- Tarea 1: `splash-batch` 17, `period-notice` 18, `achievement-copy` 46, `piece-copy` 50 = 131 en verde. eslint limpio. `check.sh app`: `nuevos 0` (base 8).
- Tarea 2: `avisos-store`, `share-piece-store`, `share-page-source`, `share-flow`, `share-page-achievement-source` = 99 en verde. eslint limpio. `check.sh app`: `nuevos 0`.
- Vitest completo de la app: 257 archivos pasan, 5625 tests pasan; únicos rojos: `test/level-display.test.ts` (2 tests, admitido).
- Mutaciones: (a) `nextIndex` con `<` en vez de `<=` hace fallar «pasa al siguiente con -40 o más, no con -39»; (b) `returnStep` que reabre con un solo aviso (`count < 1`) hace fallar «con un solo aviso y Compartir no reaparece». Ambas revertidas, árbol limpio.

## Supuestos

- `periodRangeText` del mes se arma desde `periodText` quitando el «de » inicial y poniendo mayúscula: «Noviembre de 2026».
- `PeriodKind` se declara también en `period-notice.ts` (igual a la de `piece-copy.ts`) porque así lo pide el contrato; son estructuralmente iguales.
- `periodWindowOfRef` valida rangos de dígitos (8 para semana, 6 para mes) y que la fecha exista y sea lunes.

## Desvíos

- **[Rule 1] Test existente de `useSharePieceStore`:** `share-piece-store.test.ts` afirmaba `Object.keys(store.$state)` igual a `['pending']`. Con `sharedKeys` pasó a `['pending', 'sharedKeys']` (único cambio a una línea vieja; el test sigue vigilando que no haya campo de foto).
- El número de tests fijos del plan no se usó: se partió de la corrida real.

## Stubs / Threat flags

Ninguno. Mitigaciones: T-227-21 (`sharePieces` cae a `[piece]`, con test), T-227-29 (textos armados desde fechas y números, sin `v-html`), T-227-30 (`reset()` vacía `sharedKeys`, con test).

## Self-Check: PASSED

Archivos creados y 4 commits verificados con `git log`.
