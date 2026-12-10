---
phase: 225-el-resumen-del-a-o
plan: 10
subsystem: app/share
tags: [share, year-summary, splash, mi-templo]
requires: [225-04, 225-09]
provides:
  - rama `year` en SharePieceSplash (presentación en vez de imagen)
  - Mi2026Entry.vue (entrada fija en Mi Templo)
  - YEAR_SCREEN_COPY.entry.line
affects: [225-11]
key-files:
  created:
    - el-templo-app/src/modules/progression/components/Mi2026Entry.vue
    - el-templo-app/src/modules/progression/pages/__tests__/mi-2026-entry-source.test.ts
  modified:
    - el-templo-app/src/modules/share/components/SharePieceSplash.vue
    - el-templo-app/src/modules/share/__tests__/share-splash-source.test.ts
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/modules/share/year-copy.ts
    - el-templo-app/src/modules/share/__tests__/year-copy.test.ts
metrics:
  tasks: 2
  files: 7
---

# Phase 225 Plan 10: aviso y entrada de Mi 2026 Summary

El aviso de apertura para `year` muestra la presentación de D-27 (sin componer imagen) y lleva a `/mi-2026?paso=1`, y Mi Templo suma la entrada fija «Mi 2026 en El Templo» (o «Tu camino en El Templo recién empieza» para quien no llega al piso).

## Qué se hizo

- `SharePieceSplash.vue`: `prepare` ramifica por `piece.kind === 'year'` ANTES de armar cualquier imagen. La rama `year` llama `loadYearCardCount()` (pide `fetchYearSummary()`, exige `eligible` y `entry === 'presentation'` y cuenta `yearCardSpecs(cards)`) bajo el mismo `withTimeout` de 8 s. Si falla, no es elegible o no hay tarjetas, se omite igual que cualquier pieza (log, `presented`, baja el pop-up). El `content` mínimo de la API no se dibuja ni se lee. En el template, `v-if="isYear"` pinta `YearIntroScreen variant="presentation"` (steps = tarjetas + 2, current 0) con una «×» (`SHARE_COPY.close`). «Ver mi 2026» (`onOpenYear`) cierra y hace `router.push({ name: 'mi-2026', query: { paso: '1' } })`; la «×» usa `onDismiss` (igual que «Ahora no»: el pop-up queda marcado en el store). `presented` sigue saliendo una sola vez, al mostrar, por el mismo `markPresented`. Las demás piezas no cambiaron (rama `else` con `buildImage`, `URL.createObjectURL`, Compartir y Aura).
- `Mi2026Entry.vue`: al montarse pide `fetchYearSummary()`. `eligible:false` → nada; `entry:'welcome'` → «Tu camino en El Templo recién empieza» + `welcome.notice`; presentación → «Mi 2026 en El Templo» + «N tarjeta(s) para compartir». Error atrapado, `log.warn` con `createLogger()` y queda oculta. Se abre con `router.push({ name: 'mi-2026' })` (sin `paso`: entra por la presentación). `onBeforeUnmount` con bandera `disposed` (sin `onUnmounted`).
- `MiTemplo.vue`: `<Mi2026Entry />` entre «Tus sesiones / evaluación» (`GeneralContent`) y la tarjeta «Mi Árbol».
- `year-copy.ts`: `YEAR_SCREEN_COPY.entry.line(cards)` con singular/plural.

## Ubicación final de la entrada en Mi Templo

`MiTemplo.vue`, líneas 143-145 del template (comentario + `<Mi2026Entry />`) y una línea de import (279). Queda debajo del bloque de «Tus sesiones»/evaluación y encima de «Mi Árbol». El encabezado no se tocó (el saludo vive en el layout; arriba siguen `PermissionBanner` y `TodayCard`, y un test lo fija). Elegí esa posición porque la entrada aparece de forma asíncrona (sin esqueleto) y así no empuja lo que el alumno ve primero.

## Verificación

| Chequeo | Resultado |
|---|---|
| `vitest run share-splash-source.test.ts` | 21 de 21 (13 de la 223 + 8 nuevos) |
| `vitest run mi-2026-entry-source.test.ts` | 10 de 10 |
| `vitest run src/modules/share src/modules/progression/pages/__tests__` (piezas de la 223 incluidas) | 27 archivos, 498 en verde |
| `year-copy.test.ts` | verde (+1 caso de `entry.line`) |
| Mutaciones a mano (la rama year llama a `buildImage`; quitar el chequeo de `eligible` en la entrada) | cada una hace fallar 1 test; revertidas |
| `eslint` de todos los archivos tocados | limpio |
| `check.sh app` (tras cada tarea) | `app total 21 nuevos 0` |
| API, `lint:tenant`, conteos | no tocados |

## Supuestos

1. **Cantidad de tarjetas del aviso**: el `content` del aviso es mínimo y no trae el conteo, así que el aviso hace un `GET /members/share/year` extra solo para contar tarjetas (y para no mostrar la presentación si ya no corresponde). Alternativa descartada: mostrar el renglón sin número.
2. **«×» en el aviso**: igual que en la 09, la presentación necesitaba una salida visible; se agregó (descarta como «Ahora no»).
3. **Entrada de la bienvenida**: subtítulo = `welcome.notice` («Todavía no llegás a las 10 sesiones del resumen»), fondo blanco en vez de crema para distinguirla.
4. **Entrada sin esqueleto**: aparece cuando llega la respuesta (un solo pedido por montaje de Mi Templo, sin caché).
5. Sin fecha de fin del aviso; con menos de 10 sesiones no hay aviso y la bienvenida no suma Aura (supuestos vigentes, sin cambios).

## Desvíos del plan

- Se tocaron `year-copy.ts` y `year-copy.test.ts` (no estaban en `files_modified`): el renglón «N tarjetas para compartir» tenía que salir de `YEAR_SCREEN_COPY` (regla del plan) y no existía. Cambio aditivo.
- El plan citaba `reglas-ejecutor-224.md`; se siguieron las `reglas-ejecutor-225.md` del prompt.

## Hueco anotado, no arreglado

`PushPermissionDialog` (primer arranque, nativo) no pasa por la cola de pop-ups de `useAvisosStore`: en el primer arranque de un alumno con 10 o más sesiones podrían coincidir ese diálogo y el aviso del año (hueco ya conocido de la 223 con las piezas). No se tocó porque el plan no lo pide. Para la UAT: probar un alumno elegible en un teléfono nuevo.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-225-22: la entrada y el aviso dependen de `eligible` de la API (menores y no alumnos quedan fuera; test sobre el chequeo). T-225-23: errores del pedido atrapados y entrada oculta; en el aviso, la pieza se omite sin romper la cola.

## Commits

- `33bb7bee8` feat(225-10): aviso de presentación del resumen del año
- `f27735da3` feat(225-10): Mi 2026 en El Templo desde Mi Templo

## Self-Check: PASSED

- `Mi2026Entry.vue` y `mi-2026-entry-source.test.ts`: existen
- commits `33bb7bee8` y `f27735da3` presentes en `feat/compartir-logros`
