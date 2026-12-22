---
phase: 229-video-con-sticker
plan: 07
subsystem: ci/native-test
tags: [github-actions, android-emulator, xcodebuild]
requires: [229-06]
provides: [workflow Prueba nativa del video]
affects: [229-08..229-11]
key-files:
  created:
    - .github/workflows/native-video-test.yml
    - el-templo-app/test/native-video-workflow.test.ts
  modified:
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/androidTest/java/com/eltemplo/video/VideoComposerTest.java
requirements: [VS-07]
---

# Phase 229 Plan 07: Prueba nativa del video Summary

Workflow aparte que compila el plugin y arma un video de muestra en un emulador de Android 14 y en un simulador de iPhone.

## Hecho

- `.github/workflows/native-video-test.yml`: se dispara a mano (`workflow_dispatch`) o con un push que toque `plugins/templo-video/**`, `src-capacitor/package.json`, `src-capacitor/pnpm-lock.yaml` o el propio workflow (sin filtro de ramas). Sin `secrets.`, `contents: read`, concurrencia por rama con cancelación, 40 min por trabajo.
- Android (`ubuntu-latest`): pnpm 10, Node 22, Java zulu 21, `pnpm install --frozen-lockfile`, `cap sync android`, KVM, `:templo-video:connectedDebugAndroidTest` en emulador (API 34, x86_64, google_apis) PRIMERO; después `:app:assembleStagingRelease` con `if: always()`; sube `video-android` (reportes y video de muestra, 14 días).
- iPhone (`macos-26`): `xcodebuild -list`, detecta esquema `TemploVideo` o `TemploVideo-Package` (falla mostrando la lista si no hay ninguno), elige el primer iPhone de `simctl`, `xcodebuild test`; sube `video-ios` (`TestResults.xcresult`).
- Acción de terceros fijada: `reactivecircus/android-emulator-runner@a421e43855164a8197daf9d8d40fe71c6996bb0d # v2.38.0`.
- Test de Android: el caso 1 copia el MP4 armado a `additionalTestOutputDir/muestra-con-sticker.mp4` (dentro de try/catch; sin el argumento o con falla de copia, no falla).
- Candado `native-video-workflow.test.ts` (10 tests): sin secretos/despliegues, disparadores, permisos, orden Android, esquema iOS no fijo, versiones iguales a `build-android-production.yml`, SHA de 40 caracteres con versión, `ci.yml` intacto.

## Verificación

- YAML: `python3 yaml` disponible, `yaml ok`, dos trabajos (`android`, `ios`).
- Tests: `native-video-workflow.test.ts` 10 de 10 (antes del workflow falló por archivo inexistente: RED). Junto a `templo-video-android-source.test.ts`: 34 de 34.
- Tipos: `check.sh app` → `app total 12 nuevos 0`. Eslint del test: limpio.
- Archivos tocados: solo los tres del plan (más este resumen).

## SHA de android-emulator-runner: VERIFICADO

`v2.38.0` es el último release (API pública de GitHub). El tag es anotado: objeto `c9c93e6ba9c4194322e114c40970d5983d9a07cc` → commit `a421e43855164a8197daf9d8d40fe71c6996bb0d`, confirmado dos veces (`git/tags/<sha>` y `commits/v2.38.0`). No quedó `PENDIENTE-SHA`.

## Supuestos

- Sin caché de pnpm (el lockfile de `src-capacitor` es chico; menos piezas).
- Simulador: primera línea con `iPhone` de `simctl list devices available`.
- `connected_android_test_additional_output` lo genera el plugin de Android para Gradle del módulo; si la ruta difiere, el artefacto sale vacío (`if-no-files-found: ignore`) sin romper nada.
- Proyecto Gradle `:templo-video` lo crea `cap sync` a partir del nombre del paquete.

## Desvíos

Ninguno.

## Sin compilar (lo verá el workflow)

Todo lo nativo de la fase (Android y iOS), el nombre del esquema de iOS, la ruta del video de muestra y que `assembleStagingRelease` compile sin `google-services.json`.

## Para el orquestador

- **Pedido a Franco (S-07):** OK para subir `feat/compartir-video` a GitHub (no despliega: no es `staging` ni `master`) y que cuente cómo terminó «Prueba nativa del video» (y pegue el error si falló). Android tarda del orden de 15 a 20 minutos y iPhone de 8 a 12 (estimado, sin medir; los minutos de macOS cuestan más).
- **Si falla:** cada falla se arregla con un plan corto `229-07b`, `229-07c`… (un error de compilación por vez es lo esperable). Los planes 08 a 10 NO dependen del resultado.

## Self-Check: PASSED
