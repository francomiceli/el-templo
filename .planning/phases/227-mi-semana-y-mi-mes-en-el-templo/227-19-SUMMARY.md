---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 19
subsystem: app
tags: [demo, dev-only, share, agora, splash-batch]
requires: [227-11, 227-12, 227-13, 227-15, 227-16]
provides:
  - pantalla de prueba `/resumen-demo` (solo desarrollo) con la tanda de avisos y la tarjeta de Ágora
affects: [227-20]
key-files:
  created:
    - el-templo-app/src/modules/share/demo-resumen.ts
    - el-templo-app/src/modules/share/__tests__/demo-resumen.test.ts
    - el-templo-app/src/modules/share/__tests__/demo-resumen-source.test.ts
    - el-templo-app/src/pages/ResumenDemoPage.vue
  modified:
    - el-templo-app/src/router/routes.ts
    - el-templo-app/src/router/guards.ts
    - el-templo-app/src/modules/share/__tests__/demo-hazanas-source.test.ts
    - el-templo-app/src/modules/share/__tests__/demo-piece-source.test.ts
requirements-completed: [SM-11]
duration: ~25 min
completed: 2026-12-11
---

# Phase 227 Plan 19: Pantalla de prueba de la tanda y la tarjeta Summary

`/resumen-demo` (solo `import.meta.env.DEV`) monta el `ShareSplashBatch` real (con `HazanaSplash` y `PeriodNoticeSlide`) y el `AgoraPeriodCard` real con datos de mentira, con las imágenes de semana y mes compuestas por el compositor real.

## Commits

- `529b687a5` feat(227-19): datos de mentira de la tanda y la tarjeta (D-19)
- `f988b37f7` feat(227-19): pantalla de prueba de la tanda y la tarjeta, solo desarrollo (D-19)

## Qué se hizo

- `demo-resumen.ts` (puro, reutiliza `DEMO_STUDENTS` de `demo-hazanas.ts` y `demoPeriodPiece` de `demo-piece.ts`): `parseResumenDemoQuery`, `demoBatchPieces(avisos)`, `demoPeriodResponse(caso)`, `DEMO_AURA_PER_SHARE = 2`.
- `ResumenDemoPage.vue`: marco de 390 x 844. Tanda: arma los `BatchItem` (hazañas con `achievementNoticeOf` sobre Sofía; semana y mes con `periodPendingPiece` + `buildPieceSpec` + `composePieceCard(pieceCardOf(...))` y `periodNoticeCopy`). «Compartir» marca el aviso y aplica `returnStep` (sin navegar, sin stores). Tarjeta: sección «TU RESUMEN» con `periodTabs`, `initialPeriodTab`, `periodCardView` reales y un ENCUENTROS de relleno gris (con `caso=nada` solo ENCUENTROS). «Compartir» de la tarjeta solo marca la pestaña como compartida en esa pantalla.
- Ruta `resumen-demo` en `routes.ts` (rama DEV, primer nivel, después de `hazanas-demo`, antes del catch-all) y nombre en `authAgnosticRoutes`.

## URLs de la demo (las usa el plan 20)

Base: la del servidor de desarrollo (`<dev>/resumen-demo?...`). La página lee la URL una sola vez (recarga completa al cambiar de variante). Los parámetros omitidos usan: `vista=tanda`, `avisos=3`, `en=0`, `pista=0`, `caso=ambas`, `relieve=anillas`.

Tanda (`vista=tanda`):

- 1 aviso (solo «Mi semana»): `/resumen-demo?vista=tanda&avisos=1`
- 3 avisos, abre en el podio: `/resumen-demo?vista=tanda&avisos=3`
- 3 avisos en «Mi mes»: `/resumen-demo?vista=tanda&avisos=3&en=1`
- 3 avisos en «Mi semana»: `/resumen-demo?vista=tanda&avisos=3&en=2`
- 5 avisos, abre en el podio: `/resumen-demo?vista=tanda&avisos=5`
- 5 avisos en las 100 sesiones: `/resumen-demo?vista=tanda&avisos=5&en=1`
- 5 avisos en la antigüedad: `/resumen-demo?vista=tanda&avisos=5&en=2`
- 5 avisos en «Mi mes»: `/resumen-demo?vista=tanda&avisos=5&en=3`
- 5 avisos en «Mi semana»: `/resumen-demo?vista=tanda&avisos=5&en=4`
- Con la pista de deslizar: `/resumen-demo?vista=tanda&avisos=3&pista=1`
- Ya compartido (el aviso 0): `/resumen-demo?vista=tanda&avisos=3&compartido=0`
- Ya compartido en la semana sola: `/resumen-demo?vista=tanda&avisos=1&compartido=0`
- Todos compartidos, parado en la semana: `/resumen-demo?vista=tanda&avisos=3&en=2&compartido=0,1,2`
- Otro fondo de la pieza: sumar `&relieve=barra` o `&relieve=atleta`

Tarjeta (`vista=tarjeta`):

- Con semana y mes (abre en la semana): `/resumen-demo?vista=tarjeta&caso=ambas`
- Pestaña del mes: `/resumen-demo?vista=tarjeta&caso=ambas&pestana=month`
- Solo el mes, sin ejercicios: `/resumen-demo?vista=tarjeta&caso=mes`
- Compartida (la semana ya compartida; la regla real abre en el mes): `/resumen-demo?vista=tarjeta&caso=compartida`
- Semana compartida a la vista: `/resumen-demo?vista=tarjeta&caso=compartida&pestana=week`
- Sin nada (solo ENCUENTROS, la sección no se dibuja): `/resumen-demo?vista=tarjeta&caso=nada`
- Fondos: sumar `&relieve=anillas|barra|atleta`

Contenido de los casos: semana del 7 al 13 de diciembre, 4 sesiones, 4 ejercicios; mes de noviembre, 14 sesiones, 4 ejercicios (menos en `caso=mes`, que va sin ejercicios). Aviso de 3: podio de la semana (Sofía, 1.er puesto), mes, semana. Aviso de 5: podio, 100 sesiones, antigüedad (24 meses), mes, semana.

## Verificaciones

- `demo-resumen.test.ts`: 15 tests en verde. `demo-resumen-source.test.ts`: 18 en verde.
- Los 7 archivos `demo-*` (resumen, resumen-source, hazanas, hazanas-source, piece, piece-source, year-source): 179 tests en verde.
- eslint de los archivos tocados: sin errores.
- `check.sh app`: `app total 8 nuevos 0`.
- Vitest completo de la app: 5789 pasaron, 2 fallaron (solo `test/level-display.test.ts`, el rojo admitido); 266 archivos pasaron de 267.
- Greps del `<automated>`: `DATOS DE MENTIRA`, sin red/DOM/stores en `demo-resumen.ts`, `'resumen-demo'` en `guards.ts`, «Datos de mentira, solo desarrollo» en la página.

## Supuestos

- `en` fuera de rango se valida contra la cantidad de `avisos` pedida (no contra 5).
- Sin `avisos` válido, la tanda es de 3 (la del medio).
- Con un solo aviso, «Compartir» marca compartido y `returnStep` no reabre (la demo deja la tanda visible, con el estado «compartido», para la captura).

## Desvíos

- Parámetro extra `pestana=week|month` (no estaba en el contrato): con `caso=compartida` la regla real (`initialPeriodTab`) abre en el mes porque la semana ya está compartida; sin este parámetro la captura de la semana compartida exigiría un toque. Aditivo: sin él, se usa la regla real.
- Además de las listas de `demo-hazanas-source` y `demo-piece-source` por `demo-resumen.ts`, hubo que sumar `ResumenDemoPage\.vue` a la lista de quién puede importar `demo-shared` (tercer cambio de una línea en `demo-piece-source.test.ts`, mismo caso «el archivo neutro solo lo usan las pantallas de prueba»), porque la página usa `demoShareContext`.
- `demo-resumen.ts` importa `demo-hazanas` y `demo-piece` (permitido por el plan); la página no los nombra.

## Sin verificar

- No se miró en navegador ni se sacaron capturas (las saca el plan 20): la página está tipada (`check.sh app` incluye `.vue`) y probada por fuente, pero el aspecto no se vio renderizado. El «relleno» de ENCUENTROS y el título de sección usan las mismas variables de marca que `AgoraPage.vue`, pero son estilos propios de la demo.

## Bugs o sorpresas

Ninguno. `.planning/STATE.md` sigue modificado en el worktree y no se tocó.

## Self-Check: PASSED

- Archivos creados existen; commits `529b687a5` y `f988b37f7` en la rama `feat/compartir-logros`; ningún archivo borrado.
