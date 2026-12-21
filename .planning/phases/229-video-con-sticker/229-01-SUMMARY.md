---
phase: 229-video-con-sticker
plan: 01
subsystem: app/share
tags: [video, capacitor-plugin, contract, copy]
requires: []
provides:
  [TemploVideo contract, videoErrorNotice, videoSupported, SHARE_COPY.video*]
affects: [229-03..229-06, 229-08..229-10]
key-files:
  created:
    - el-templo-app/src/modules/share/video-types.ts
    - el-templo-app/src/modules/share/video-plugin.ts
    - el-templo-app/src/modules/share/video-errors.ts
    - el-templo-app/src/modules/share/__tests__/video-types.test.ts
    - el-templo-app/src/modules/share/__tests__/video-errors.test.ts
    - el-templo-app/src/modules/share/__tests__/video-plugin-source.test.ts
  modified:
    - el-templo-app/src/modules/share/share-copy.ts
requirements: [VS-01, VS-04]
---

# Phase 229 Plan 01: Contrato del plugin TemploVideo Summary

Contrato tipado y testeado entre la app y el plugin `TemploVideo`: números, validadores de lo que devuelve el plugin, textos nuevos y mapa código de error a aviso.

## Hecho

- `video-types.ts`: constantes (`VIDEO_MAX_MS`, `VIDEO_COMPOSE_TIMEOUT_MS`, etc.), `PickedVideo`, `ComposedVideo`, `VIDEO_ERROR_CODES`, `TemploVideoPlugin`, `isPickedVideo`, `isComposedVideo`, `allowsVideo`, `clampPercent`, `videoErrorCodeOf`.
- `video-plugin.ts`: único archivo con `registerPlugin`; `videoSupported()` atrapa excepciones.
- `video-errors.ts`: `switch` exhaustivo con `never`; `CANCELED` da `null`.
- `share-copy.ts`: bloque de textos de video sumado al final, claves existentes intactas.

## Commits

- Tarea 1: contrato, números y validadores (feat(229-01), ver `git log`).
- Tarea 2: textos y mapa de errores (feat(229-01), ver `git log`).

## Verificación

- Tests nuevos + `share-copy.test.ts`: 4 archivos, 36 tests en verde (video-types 15).
- `check.sh app`: `app total 12 nuevos 0`.
- eslint sobre los 7 archivos tocados: limpio.
- Suite entera de la app: 311 archivos en verde, 1 rojo (`test/level-display.test.ts`, el ajeno admitido); 7304 tests en verde, 1 rojo.
- RED confirmado antes de implementar (los 3 archivos de test fallaban por falta de módulo).

## Supuestos

- `videoErrorCodeOf` también lee `message` de un objeto plano (no solo de `Error`), porque el rechazo de Capacitor llega como objeto con `code` y `message`.
- `video-types.ts` tiene un test extra que prohíbe `base64` (regla del plan: el video no viaja como datos).

## Desvíos

Ninguno: el plan se ejecutó como estaba escrito. Los dos commits de código se separaron por tarea.

## Sin compilar

Nada nativo en este plan.

## Self-Check: PASSED
