---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 14b
subsystem: app (el-templo-app), compartir
tags: [tanda, splash, compartir, vuelta, D-08]
requires: ["227-14"]
provides:
  - "SharePieceSplash.vue recuerda el aviso que se fue a compartir y reabre la tanda al volver (D-08)"
affects: []
key-files:
  modified:
    - el-templo-app/src/modules/share/components/SharePieceSplash.vue
    - el-templo-app/src/modules/share/__tests__/share-splash-source.test.ts
    - el-templo-app/src/modules/share/__tests__/hazana-splash-source.test.ts
metrics:
  tests_total_app: 5697 pasan, 2 rojos ajenos (level-display)
---

# Fase 227 Plan 14b: la tanda vuelve tras compartir

## Qué se hizo

- `awaiting` (`{ index, key } | null`, variable simple del script): `onBatchShare(i)` lo guarda ANTES de abrir la pieza (`achievementPendingPiece` para hazañas, `{ key, content, compact: false }` para semana y mes) y de navegar; luego `show = false` y `router.push({ name: 'compartir' })`. Si la hazaña ya no tiene pieza pendiente solo cierra (sin `awaiting`, `onHide` suelta todo como siempre).
- `onHide`: no suelta imágenes ni avisos si hay `awaiting` (o si la tanda ya se reabrió).
- `watch(() => route.name)` al final del script: si `before === 'compartir'`, `now !== 'compartir'` y hay `awaiting`, usa `returnStep({ index, count: items.length, tapped: pieceStore.wasShared(key) })`. Si reabre: actualiza `shared` de cada aviso con `wasShared`, `index = step.index`, `hint = false`, `animate = false`, `show = true`. Si no, `releaseImages()`. `awaiting = null` siempre. No manda `presented`, no vuelve a preparar, no toca la cola.
- Desmontaje: `awaiting = null` y `releaseImages()` (ya existía).

## Commits

| Commit | Mensaje |
| --- | --- |
| d61752ba3 | feat(227-14b): la tanda vuelve tras compartir (D-08) |

## Verificaciones

- `<automated>`: `src/modules/share/__tests__` + `src/stores/__tests__` = 69 archivos, 1787 tests en verde; `returnStep(` presente (1), `wasShared(` (4); `void sendPresented(` = 1; `reliefStorage.` = 1; `omit` sin `clearPrompt`; sin medidas de layout, `v-html` ni `console.`; eslint limpio; `check.sh app` `nuevos 0` (total 8 = base).
- Vitest completo de la app: 259 archivos pasan, 5697 tests pasan; únicos rojos: `test/level-display.test.ts` (2 tests, admitido).
- Mutación (hecha después de commitear, revertida con copia del archivo; árbol limpio): quitar `awaiting !== null` de `onHide` hace fallar «onHide no suelta nada si hay un aviso esperando».
- Tests nuevos (7, en `share-splash-source.test.ts`): `awaiting` antes de abrir/navegar, vuelta si la ruta falla, `watch` con `returnStep` + `wasShared`, reapertura (índice, hint, animate, `shared`), sin `presented`/`clearPrompt`/`prepareBatch`/`createObjectURL` en la vuelta, guardia de `onHide`, desmontaje. En `hazana-splash-source.test.ts` se sumaron 3 líneas dentro del caso de «Compartir» de la hazaña (orden de `awaiting`); no se tocó ninguna línea existente.

## Supuestos

- Si `router.push` resuelve con una falla de navegación (la pantalla de compartir no se abrió), la tanda se reabre en el mismo aviso en vez de quedar huérfana con las imágenes retenidas. No lo pedía el plan; es un borde que evita fuga y pantalla perdida.
- `onHide` también ignora el evento si `show` ya volvió a `true` (reapertura rápida antes de que termine la transición).
- `animate = false` queda así hasta la próxima tanda (`prepareBatch` lo pone en `true`).

## Desvíos

Ninguno. No se probó en dispositivo ni en un montaje real (no hay `@vue/test-utils`): la vuelta se cubre con tests de fuente y tipos; conviene mirarla en el UAT (compartir el primero de varios, volver, compartir el último, volver sin compartir, tanda de un solo aviso).

## Stubs / Threat flags

Ninguno. T-227-34 (la vuelta no manda eventos, test de fuente), T-227-31 (sin medidas de layout), T-227-30 (desmontaje sin cambios).

## Self-Check: PASSED

Commit d61752ba3 verificado con `git log`; archivos modificados presentes.
