---
phase: 220-barra-de-abajo-oraculo
plan: 01
subsystem: app (el-templo-app)
tags: [oraculo, pinia, textos, typecheck-baseline, tests]
requires: []
provides:
  - 220-TYPECHECK-BASELINE.md (HEAD 146a03158, 20 errores en 11 pares, 2 tests rojos previos)
  - src/constants/oraculo-copy.ts (todos los textos nuevos de la fase)
  - usePlanSummaryStore (resumen del plan compartido, pedido en vuelo único, descarte de respuestas tardías)
  - branchToday (hoy de la sede, null sin perfil)
  - PlanesPage pidiendo el resumen por el store
affects: ["220-02", "220-03", "220-04", "220-05", "220-06", "220-07"]
tech-stack:
  added: []
  patterns: ["store de composición con contador generation (como useEncuentrosStore)", "test de lectura del .vue como texto"]
key-files:
  created:
    - .planning/phases/220-barra-de-abajo-oraculo/220-TYPECHECK-BASELINE.md
    - el-templo-app/src/constants/oraculo-copy.ts
    - el-templo-app/src/constants/__tests__/oraculo-copy.test.ts
    - el-templo-app/src/stores/usePlanSummaryStore.ts
    - el-templo-app/src/stores/__tests__/plan-summary-store.test.ts
    - el-templo-app/src/modules/plan/utils/branch-today.ts
    - el-templo-app/src/modules/plan/utils/__tests__/branch-today.test.ts
    - el-templo-app/src/modules/plan/pages/__tests__/planes-page-source.test.ts
  modified:
    - el-templo-app/src/modules/plan/pages/PlanesPage.vue
requirements-completed: [NAV-01]
metrics:
  tasks: 3
  files: 9
  completed: 2026-11-30
---

# Fase 220 Plan 01: base de la fase (línea de base, textos, resumen del plan compartido)

La fase tiene línea de base de `vue-tsc`, todos sus textos nuevos en un solo archivo con test, y el resumen del
plan en un store que comparte el pedido en vuelo, descarta respuestas posteriores a `reset()`, conserva el resumen
ante una falla y nunca marca "visto". `PlanesPage` lo usa y se ve y se comporta igual que antes.

## Commits

- `d88162db6` docs(220-01): línea de base de typecheck
- `66be918f4` feat(220-01): textos de Oráculo, Ágora y la tarjeta de planes
- `b967e73e0` test(220-01): store del resumen del plan y hoy de la sede (RED: los módulos no existían)
- `616b194a4` feat(220-01): resumen del plan compartido y hoy de la sede (GREEN)
- `b1b5d1d78` feat(220-01): Planes pide el resumen por el store compartido

## Verificación

- Typecheck (`vue-tsc`, comando de pares de `220-EJECUTORES.md`): tras cada tarea la salida es IGUAL al bloque
  "Pares" de la línea de base (20 errores, 11 pares, ningún par nuevo). Comparado con `diff` contra el bloque.
- Tests nuevos verdes: `oraculo-copy` 7, `plan-summary-store` 16, `branch-today` 3, `planes-page-source` 6;
  `planes-view.test.ts` (23) verde sin tocarlo. 55 casos en total.
- Suite completa de la app ANTES de la fase (HEAD `146a03158`): 142 archivos verdes y 1 rojo, 2560 tests verdes y 2
  rojos, los dos en `test/level-display.test.ts` (6 niveles, el test espera 5). Confirmado, anotado en la línea de
  base, NO arreglado.
- eslint sobre todos los archivos tocados: 0 errores. Prettier aplicado antes de cada `git add`.
- Chequeo SCSS de `PlanesPage.vue`: `OK`.
- Greps de aceptación: `oraculo-copy.ts` sin `import` y con 6 líneas `[BORRADOR]`; `usePlanSummaryStore.ts` sin
  `markPlanSummarySeen`/`useUserStore`/`createLogger` y con 1 sola llamada `fetchPlanSummary(`;
  `markPlanSummarySeen` fuera de tests solo aparece en `modules/plan/api.ts` y `PlanesPage.vue`; el diff de
  `PlanesPage.vue` cae todo entre `<script setup` (L120) y `</script>` (L365); `planes-view.ts` y su test, y
  `level-display.*`, sin tocar; `package.json` y lockfile sin cambios.

## Mutaciones probadas (todas pusieron el test en rojo y se revirtieron)

- `oraculo-copy`: `ctaView` = "Ver ranking" cae en "ningún texto usa vocabulario prohibido"; `ctaRenew` igual a
  `ctaView` cae en "los dos botones son distintos".
- Store: quitar la comparación de `generation` en `run()` (3 casos rojos: stale con éxito, stale con falla,
  reset + load nuevo); quitar `if (inFlight)` (2 rojos, incluido "una sola llamada"); el `finally` baja `loading`
  sin mirar `generation` (rojo "el pedido viejo no baja loading del nuevo"); la falla vacía `summary` (rojo DP-15);
  `reset()` sin limpiar `inFlight` (2 rojos).
- `branchToday`: ignorar `branchTimezone` (rojo en la zona propia); devolver la zona por defecto sin perfil (rojo
  en "sin perfil devuelve null").
- `PlanesPage.vue`: volver a `fetchPlanSummary(`, quitar la llamada a `markPlanSummarySeen`, volver a `todayInTz(`
  y cambiar `log.error` por `log.warn`: cada una pone en rojo su caso.

## Desvíos / decisiones

- Ninguno respecto del contrato. Solo cosméticos: el error de `src/router/routes.ts` de la línea de base está en la
  línea 151 y no en la 145 (mismo código y archivo; el plan compara por par).
- El store arma el pedido con una función interna `run(mine)` y libera `inFlight` con un `.finally` adjunto DESPUÉS
  de asignarlo, en lugar de limpiarlo dentro del `finally` del propio pedido. Mismo comportamiento y más robusto:
  si `fetchPlanSummary()` fallara de forma síncrona, el `finally` interno correría antes de la asignación y
  dejaría una promesa vieja guardada para siempre. `reset()` además pone `inFlight` en null y la liberación solo
  actúa si `inFlight` sigue siendo ese mismo pedido.
- Con `status: 'stale'` `loadSummary` no toca `summary` ni `summaryError`, pero el `finally` igual marca
  `summarySettled` (como pedía el plan: "el `finally` queda exactamente como está"). Solo ocurre con un logout a
  mitad de pedido, con la pantalla ya yéndose.
- La decisión de qué nivel de log usar queda en cada pantalla (DP-14): el store no loguea, `PlanesPage` sigue con
  `log.error('Failed to load plan summary', { error })`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin endpoints, rutas de auth ni esquemas nuevos. T-220-01 (respuesta tardía tras `reset()`) y T-220-02
(el store nunca llama a `api.post`) están cubiertos por tests. El `reset()` al desloguear lo cablea el plan 06.

## Para los planes siguientes

- `usePlanSummaryStore`: estado `summary`, `loading`, `lastLoadOk`; `load()` devuelve `ok | error | stale`;
  `reset()`/`cleanup()`. La tarjeta debe tratar `lastLoadOk === false` como falla de carga aunque haya `summary`
  anterior.
- `branchToday(profile, now?)` en `src/modules/plan/utils/branch-today.ts`.
- `planes-page-source.test.ts` queda listo para que el plan 05 sume las afirmaciones del enlace "Oráculo".

## Self-Check: PASSED

Archivos creados presentes; los 5 commits están en `git log`; la línea de base y la suite comparan igual.
