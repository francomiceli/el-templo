---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 15
subsystem: app (el-templo-app), Ágora
tags: [agora, tarjeta, periodo, composable, puro, tdd]
requires: ["227-06", "227-11", "227-14b"]
provides:
  - "period-api.ts: fetchSharePeriod, SharePeriodResponse (valida la forma; inválido = no elegible + log)"
  - "agora-period-card.ts: periodTabs, initialPeriodTab, exerciseLineText, periodCardView, PeriodCardView"
  - "useSharePeriod.ts: status, data, load, cleanup (generación; descarta respuestas viejas)"
affects: ["227-16"]
key-files:
  created:
    - el-templo-app/src/modules/share/period-api.ts
    - el-templo-app/src/modules/share/__tests__/period-api.test.ts
    - el-templo-app/src/modules/agora/utils/agora-period-card.ts
    - el-templo-app/src/modules/agora/utils/__tests__/agora-period-card.test.ts
    - el-templo-app/src/modules/agora/composables/useSharePeriod.ts
    - el-templo-app/src/modules/agora/composables/__tests__/useSharePeriod.test.ts
  modified: []
requirements-completed: [SM-05]
---

# Fase 227 Plan 15: datos de la tarjeta «Tu resumen» de Ágora

Los datos de la tarjeta, sin pantalla (la dibuja el plan 16): el pedido a `GET /members/share/period`, las reglas puras de qué muestra y el composable de carga.

## Qué se hizo

- `period-api.ts`: `fetchSharePeriod()` pide `/members/share/period` y valida la forma del contrato del plan 06 (`eligible` booleano; si es true, `today` texto, `auraPerShare` número o null, `week`/`month` null o un período con `ref`, `start`, `end`, `sessions`, `exercises[]` y `shared` bien tipados). Otra forma: devuelve `{ eligible: false }` y registra con `createLogger('share-period-api').error` (T-227-36). Los errores del pedido NO se atrapan (decide el composable).
- `agora-period-card.ts` (puro): `periodTabs` (semana, mes, solo los que hay; no elegible = []), `initialPeriodTab` (la primera no compartida en orden semana, mes; si todas compartidas, la primera; null sin pestañas), `exerciseLineText` (sale de las celdas de `periodCard`, así hereda el filtro y el orden dominadas, vertical, plancha, squats), `periodCardView` (rótulo `PERIOD_TITLES`, unidad `sessionsUnit`, período `periodRangeText`, Aura solo si > 0, nota `sharedNote`).
- `useSharePeriod.ts`: `status`, `data`, `load()`, `cleanup()`. Cada `load` sube una generación; lo que llega de una anterior o después de `cleanup()` se descarta (datos, estado y log). Error: `status 'error'`, `data null` y `createLogger('agora-period').error` (sin cuadro de error). Sin `onUnmounted`.

## Commits

| Hash | Mensaje |
|------|---------|
| 218efddcf | test(227-15): datos y reglas de la tarjeta de Ágora (rojo) |
| 6633d1599 | feat(227-15): datos y reglas de la tarjeta de Ágora (D-09, D-10, D-11) |
| 7fb17e623 | test(227-15): carga de la tarjeta de Ágora (rojo) |
| 146d07ace | feat(227-15): carga de la tarjeta de Ágora |

## Verificaciones

- RED confirmado en los dos pares (los tests fallaban al importar el módulo inexistente).
- Tarea 1: `period-api` 15 tests + `agora-period-card` 22 tests = 37 en verde. eslint limpio. Sin imports de `vue`, `pinia`, `stores/` ni `boot/axios` en `agora-period-card.ts`. `check.sh app`: `app total 8 nuevos 0`.
- Tarea 2: `useSharePeriod` 10 tests en verde. Sin `onUnmounted` ni `console.`. eslint limpio. `check.sh app`: `nuevos 0`.
- Vitest completo de la app: 262 archivos pasan, 5744 tests pasan; únicos rojos `test/level-display.test.ts` (2 tests, admitido).
- Contrato verificado contra `el-templo-api/src/modules/share/period-view.ts` (`SharePeriodItem`: `ref`, `start`, `end`, `sessions`, `exercises`, `shared`): los tipos de la app coinciden.

### Mutaciones

| Mutación | Qué cayó |
|----------|----------|
| `initialPeriodTab` siempre devuelve la semana (`pending` forzado a `undefined`) | 1 test: «semana compartida y mes no: el mes» |
| `load` sin el descarte por generación (primer `if (mine !== generation)`) | 2 tests: «dos load seguidos donde el primero responde último» y «cleanup y después responde» |

Ambas revertidas con `git checkout` de un archivo ya commiteado (árbol limpio).

## Supuestos

- `period-api.ts` valida de forma superficial `exercises` (que sea un arreglo); el filtro fino de cada línea (familia, unidad, mínimo positivo) ya lo hace `periodCard` al armar las celdas, así no se duplica.
- `exerciseLineText` arma «+ de 1 min de vertical» a partir de la celda (`small` «MIN» en minúscula + «de» + rótulo), lo que garantiza el mismo orden y filtro que la pieza.
- `initialPeriodTab` con solo una pestaña devuelve esa, esté o no compartida (supuesto 1).
- `cleanup()` solo sube la generación: si había un pedido en vuelo, `status` queda como estaba (por ejemplo `loading`). La página vuelve a llamar a `load()` al volver, que lo reinicia. No se pasa a `idle` para no cambiar estado «después» de `cleanup`.
- El período del mes sigue todo el mes siguiente (D-10): lo decide el servidor (plan 06); la app no mira fechas ni reloj.
- Carga y esqueleto condicionado a «la última vez hubo tarjeta» son de la pantalla (plan 16), no de este composable.

## Desvíos

- Cantidad de tests: no se usó número fijo del plan; los de la corrida real son 15 + 22 + 10.
- Ninguno funcional: plan ejecutado como estaba escrito.

## Stubs / Threat flags

Ninguno. Mitigaciones: T-227-36 (forma inválida cae a no elegible, 10 casos con test), T-227-37 (generación + `cleanup()`, con test y mutación).

## Self-Check: PASSED
