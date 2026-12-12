---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 09
subsystem: sessions / training (estiramiento post-clase)
tags: [estiramiento, aura, D-18, SM-10]
requires: ["227-08"]
provides:
  - "STRETCH_AURA_MIN_SECONDS = 300 en el servidor y STRETCH_AURA_SECONDS = 300 en la app"
  - "GET /api/sessions/stretch/today informa auraMonthlyCap y auraMonthlyCapReached"
  - "StretchPlayer: aviso con stretchAuraHint y confirmación con needsEarlyFinishConfirm"
key-files:
  modified:
    - el-templo-api/src/modules/sessions/stretch-service.ts
    - el-templo-api/src/modules/sessions/stretch-schemas.ts
    - el-templo-api/test/sessions/stretch-complete.test.ts
    - el-templo-api/test/sessions/stretch-today.test.ts
    - el-templo-app/src/modules/training/utils/stretchSession.ts
    - el-templo-app/src/modules/training/utils/__tests__/stretchSession.test.ts
    - el-templo-app/src/modules/training/types/stretch.ts
    - el-templo-app/src/modules/training/pages/StretchPlayer.vue
  created:
    - el-templo-app/src/modules/training/pages/__tests__/stretch-player-aura-source.test.ts
metrics:
  tasks: 2
  commits: 2
---

# Fase 227 Plan 09: estiramiento a 5 minutos y tope del mes (D-18) Summary

El estiramiento suma Aura recién a los 300 s medidos por el servidor (antes 180) y la vista de hoy le dice a la app si el alumno ya llegó al tope del mes, para que el reproductor no le prometa Aura.

## Qué se hizo

**Servidor (commit `19302272c`)**
- `STRETCH_AURA_MIN_SECONDS = 300` y cabecera «al menos 5 minutos». Los comentarios de `db/schema/*` y `aura/types.ts` no se tocaron (regla del plan).
- `StretchTodayView` suma `auraMonthlyCap` (= `STRETCH_AURA_MONTHLY_CAP`) y `auraMonthlyCapReached`. `toView` llama a `countStretchAuraInMonth` (el conteo del hotfix, sin reescribirlo) con el `userId` y el `localDate` de la oferta; `noneView` devuelve el tope y `false`. Los dos campos se declararon en `stretchTodayResponse`.
- `stretch-complete.test.ts`: toda duración que espera Aura sale de `STRETCH_AURA_MIN_SECONDS` (`CON_AURA_S/MS` = umbral + 60 s, `SIN_AURA_S/MS` = umbral - 60 s).
- `stretch-today.test.ts`: casos nuevos (u) a (u5), ver abajo.

**App (commit `b505dd6b3`)**
- `stretchSession.ts`: `STRETCH_AURA_SECONDS = 300`, `StretchAuraHint`, `stretchAuraHint`, `needsEarlyFinishConfirm`, `EARLY_FINISH_TITLE`. El «5» sale de `STRETCH_AURA_SECONDS / 60`.
- `types/stretch.ts`: `auraMonthlyCap?` y `auraMonthlyCapReached?` opcionales.
- `StretchPlayer.vue`: `hint` computado; clases `--ok` y `--neutral` (neutro = mismo color que el pendiente); `earlyFinishDialogOpts.title = EARLY_FINISH_TITLE`; `onFinish` usa `needsEarlyFinishConfirm`. `capReached` es true solo si el servidor mandó `auraMonthlyCap` numérico y `auraMonthlyCapReached === true`. El 10 no se escribe en la app.

## Casos tocados en `stretch-complete.test.ts` (revisado el archivo entero)

- `avanzar(4 * MIN)` -> `avanzar(CON_AURA_MS)`: (a), (b), (e), (f), (r), (r2), (k3), (n), (o) (9 casos).
- (a): `durationSeconds` entre `CON_AURA_S - 1` y `+ 1`; `minutes` = `Math.round(CON_AURA_S / 60)` (6). Título sin «4 minutos».
- (d): 300 s dan Aura y 299 s no, derivado de la constante; título «justo en el umbral (5 minutos): ...».
- (f2): oferta sembrada con `startedAt = now - CON_AURA_MS` y `durationSeconds: CON_AURA_S`.
- (f3): sembrada con `SIN_AURA_S` (240 s: hubiera dado Aura con el umbral viejo, así que el caso ahora falla si el umbral vuelve a 180); título sin «180».
- (k2): reingreso con `avanzar(SIN_AURA_MS)` y aserciones de duración derivadas; título sin «180».
- Sin cambios porque no dependen del umbral: (c) 2 min sin Aura, (g), (h), (i) sin `started` (5 min pero sin duración), (j), (k), (l), (m) (2 min con `startedAt` falso), (p), (q).
- `grep -nE '\b(179|180|239|240|241)\b|4 \* MIN'` sobre el archivo: vacío.

## `stretch-today.test.ts` (nuevos, no corridos local: corren en CI)

- (u) sin Aura este mes: `auraMonthlyCap: 10`, `auraMonthlyCapReached: false`.
- (u2) 9 filas -> false, la 10ª -> true (borde).
- (u3) 10 filas del MES ANTERIOR -> false (falla si se ignora el mes).
- (u4) 10 filas de OTRO alumno -> false (falla si se ignora el alumno), con control de que la siembra del otro existe.
- (u5) sin oferta: `status: "none"`, tope informado, `false`, aunque haya 10 filas del propio alumno (el plan pedía solo «sin oferta»; se sembró para que el caso valga).

## Verificaciones

| Verificación | Resultado |
|---|---|
| `check.sh api` | `api total 5 nuevos 0` |
| `check.sh app` | `app total 8 nuevos 0` |
| `tsc -p tsconfig.test-check.json` (heap 8192) filtrado por `stretch-(complete\|today)`, `stretch-service`, `stretch-schemas` | 0 errores |
| `lint:tenant` | exit 0, `DISCREPANCIAS: 0` |
| prettier API (4 archivos) | limpio |
| eslint app (5 archivos) | exit 0 |
| Unit app tocados + `stretch-store` + `useStretchPlayer` | 4 archivos, 73 tests en verde (34 de `stretchSession`, 5 de fuente nuevos) |
| Vitest completo de la app | 254 de 255 archivos, 5579 de 5581 tests; rojo: `test/level-display.test.ts` (ver bugs) |
| Suite unit completa de la API | 103 de 105 archivos, 3169 tests en verde; rojos admitidos: `olimpo-notice` y `profile-photo-reencode` (falta `sharp`) |
| Integración de la API (`stretch-complete`, `stretch-today`) | NO corrida local: corre en CI |

## Supuestos

- `auraMonthlyCapReached` se calcula con el `localDate` de la oferta (igual que `awardAura`), no con el de `resolveToday`: son el mismo día porque la oferta se busca por el día local de hoy.
- Con `auraMonthlyCap` ausente (servidor viejo) la app asume que no llegó al tope; con el tope alcanzado y `cap` nulo, `stretchAuraHint` cae al aviso normal.
- El aviso neutro se muestra desde que abre el reproductor y durante todo el estiramiento (UI-SPEC E). Al terminar con el tope alcanzado no se pide confirmación aunque falten minutos.

## Desvíos del plan

- Ninguno de fondo. `toView` ahora recibe `userId` (firma interna privada) para poder contar el tope.
- Se agregó el caso borde 9 filas / 10 filas en (u2) y el control de siembra en (u4), más allá de los cinco casos pedidos.

## Bugs o sorpresas

- `test/level-display.test.ts` (app) falla con y sin este plan: espera 5 niveles y `TRAINING_LEVELS` ya incluye `kairos` (commits `a669156eb`/`fca0bd956`, ajenos a la 227). No se tocó.
- Compatibilidad (A6/A7, va al UAT del plan 21): las apps ya instaladas siguen diciendo «Con 3 minutos sumás AURA» mientras el servidor exige 300 s; entre 180 y 299 s esas apps prometen Aura y el servidor no la acredita. No se arregla en el servidor, que es la verdad.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas ni tablas nuevas; el conteo del tope lleva `tenantWhere` y `userId` (T-227-13).

## Self-Check: PASSED
