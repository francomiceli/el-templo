---
phase: 220-barra-de-abajo-oraculo
plan: 03
subsystem: app (el-templo-app)
tags: [oraculo, tarjeta-de-planes, plan-timeline, modelo-puro, tests]
requires: ["220-01", "220-02"]
provides:
  - plan-timeline.ts con datos nuevos del nodo actual (range, daysLeft, daysLeftLabel, classesLeft, state) y expiredOn del modelo sin plan
  - buildPlanCard (modelo puro de la tarjeta de planes de Oráculo, 13 estados)
  - __tests__/plan-fixtures.ts (fixtures de fechas relativas compartidas)
affects: ["220-04", "220-05", "220-06", "220-07"]
tech-stack:
  added: []
  patterns: ["la tarjeta lee el modelo de Tu plan y no recalcula nada (DP-12)", "lectura del .ts como texto para fijar la regla única"]
key-files:
  created:
    - el-templo-app/src/modules/plan/utils/plan-card.ts
    - el-templo-app/src/modules/plan/utils/__tests__/plan-card.test.ts
    - el-templo-app/src/modules/plan/utils/__tests__/plan-fixtures.ts
  modified:
    - el-templo-app/src/modules/plan/utils/plan-timeline.ts
    - el-templo-app/src/modules/plan/utils/__tests__/plan-timeline.test.ts
requirements-completed: [NAV-01]
metrics:
  tasks: 2
  files: 5
  completed: 2026-11-30
---

# Fase 220 Plan 03: modelo de la tarjeta de planes

`buildPlanCard()` devuelve, para cada una de las 13 filas de la tabla de estados del UI-SPEC, lo que la tarjeta
dibuja, y lo hace leyendo solo `buildPlanTimeline()`: la regla de "por vencer", los días, el saldo y las fechas
son los de "Tu plan". No se tocó ningún `.vue`.

## Commits

- `8fddbd8c0` test(220-03): datos del plan actual para la tarjeta de Oráculo (RED: 22 rojos)
- `9806bce45` feat(220-03): el modelo de Tu plan expone rango, días, saldo y estado
- `1f3058bea` test(220-03): un test por estado de la tarjeta de planes (RED: el módulo no existía)
- `3d782c85f` feat(220-03): modelo puro de la tarjeta de planes de Oráculo

## Qué cambió en `plan-timeline.ts` (solo aditivo)

- `CurrentNode` suma `range`, `daysLeft`, `daysLeftLabel`, `classesLeft` y `state` (tipo nuevo exportado `CurrentState`).
- `currentPill` ahora arma la pill a partir de `currentState()` (pausa primero, después "Vence pronto" con las
  mismas condiciones de antes): estado y pill no se pueden separar.
- `no-plan` suma `expiredOn` (una sola variable para el campo y para el `text`, que sale idéntico).
- `isSpecial`, `periodRange`, `daysLeftText` y `hasClassBalance` siguen privadas. `EXPIRING_SOON_DAYS` aparece
  2 veces en el archivo, igual que antes (la definición y la comparación de `currentState`).
- Los 34 tests que ya existían siguen verdes sin tocar sus afirmaciones; la única edición es sumar
  `expiredOn: '10 oct'` al `toEqual` de "Sin plan activo", como pedía el plan. `planes-view.test.ts` (23) verde.

## Verificación

- Typecheck (`vue-tsc`, comando de pares): tras cada tarea, salida IGUAL al bloque "Pares" de la línea de base
  (20 errores, 11 pares, ningún par nuevo; `diff` vacío).
- Tests: `plan-timeline` 56 (22 nuevos), `plan-card` 63, `planes-view` 23, `branch-today` 3: 145 verdes en la
  carpeta `plan/utils/__tests__`.
- eslint sobre `plan/utils/` completo: 0. Prettier `--check` limpio.
- Greps: `plan-card.ts` importa solo `src/constants/oraculo-copy`, `../types` y `./plan-timeline`; sin comentarios,
  no contiene `EXPIRING_SOON_DAYS`, `planCategory`, `formatShortDateEs`, `daysBetween`, `classesBudget`,
  `classesRemaining` ni `pauseEndDate`; una sola llamada a `buildPlanTimeline(`. Ningún `.vue` en el diff.

## Mutaciones probadas (todas pusieron tests en rojo y se revirtieron)

Task 1 (`plan-timeline.ts`):
- `daysLeftLabel` también con días negativos: 2 rojos (el caso nuevo y el existente "pausa con fin ya pasado: no inventa días").
- `classesLeft` sin mirar `hasClassBalance`: 1 rojo (plan regular con tope mensual).

Task 2 (`plan-card.ts`):
- Orden pausa/próxima invertido en la situación: 1 rojo (fila 8 con próxima).
- `ctaRenew` permitido con próxima cargada: 3 rojos (fila 6 por vencer, fila 6 vence hoy, transversal).
- Falla con `loadFailed` devuelve el modelo de bienvenida: 4 rojos (fila 2 x2, DP-17 x2).
- Punto desde `summary.hasUnseen` en vez de `hasUnseenPlan`: 7 rojos (filas 13, transversal y lectura del archivo).
- `tone: 'sin-plan'` en la bienvenida: 2 rojos (fila 12 y transversal del tono).
- Los días ganan sobre el saldo de clases en el reloj: 4 rojos (fila 7).
- Importar `EXPIRING_SOON_DAYS` en `plan-card.ts`: 2 rojos (regla única e imports).
- El saldo gana sobre "Vence hoy" en la situación: 1 rojo (DP-32).

## Desvíos / decisiones

- **Fixtures compartidas:** se extrajeron `item`, `summary`, `hist`, `d`, `TODAY`, `Y` e `inDays` a
  `__tests__/plan-fixtures.ts` (no es un test: vitest solo corre `*.test.ts`). `plan-timeline.test.ts` las importa en
  lugar de definirlas; no cambió ninguna afirmación. Menos duplicado que copiar los helpers.
- **Rama inalcanzable:** si `buildPlanTimeline` devolviera un `timeline` sin `current` y sin `gap`, la tarjeta
  responde con el modelo de error (nunca "Todavía no tenés plan"). Hoy `buildPlanTimeline` no puede producirlo
  (sin actual y con próxima siempre arma el `gap`), por eso no tiene test.
- `buildPlanCard` con `summary` presente y `today: null` (sin perfil) devuelve "cargando", también con `loadFailed`
  (el error solo aplica sin resumen, como pide la fila 2 y DP-15).
- Con fin ya pasado y sin pausa, un plan regular queda en `state: 'expiring'` (la regla de "Tu plan" cuenta
  `daysLeft <= 3`, incluidos negativos), con "Vence pronto", ícono `schedule` y "Renovar". Es lo que dice la pill de
  "Tu plan" hoy; no se cambió. Está cubierto el reloj (ícono `schedule`, sin número).
- Los textos de la tarjeta se leen como `PLAN_CARD_COPY.x` (sin alias local), para cumplir el patrón del `key_link`.

## Para los planes siguientes

- Plan 04: `OraculoPlanCard.vue` recibe `PlanCardModel` y dibuja `dial` (`track` / `ring` / `icon`), `dialSrText`
  (para lector de pantalla), `busy` (`aria-busy`) y `tone` (`'sin-plan'` = tarjeta oscura). `title` y `situation`
  en `null` = barra de esqueleto. El aro con `progress: 0` no dibuja arco; con `unit: null` no hay leyenda.
- Plan 06 (portada): `buildPlanCard({ summary: store.summary, today: branchToday(profile), loadFailed: store.lastLoadOk === false, hasUnseenPlan: oraculoNotices(...).plan })`.
- `dot` ya trae el aviso de plan cargado; la portada no debe leerlo de `summary.hasUnseen`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin endpoints, rutas ni esquemas nuevos. T-220-08 (dos reglas de "por vencer"), T-220-09 (falla como "sin
plan"), T-220-10 (montos) y T-220-11 (punto contra el botón) están cubiertos por tests con mutación.

## Self-Check: PASSED

Archivos creados presentes (`plan-card.ts`, `plan-card.test.ts`, `plan-fixtures.ts`); los 4 commits están en
`git log`; typecheck igual a la línea de base; worktree limpio salvo este documento.
