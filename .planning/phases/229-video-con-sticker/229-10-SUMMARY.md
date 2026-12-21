---
phase: 229-video-con-sticker
plan: 10
subsystem: app/share
tags: [video, resume, android-restart, cache]
requires: [229-09]
provides: [reinicio de Android con video, limpieza de caché al arrancar]
key-files:
  modified:
    - el-templo-app/src/modules/share/share-resume.ts
    - el-templo-app/src/boot/share-resume.ts
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/modules/share/useShareVideo.ts
    - el-templo-app/src/boot/__tests__/share-resume.test.ts
    - el-templo-app/src/modules/share/__tests__/share-page-source.test.ts
  created:
    - el-templo-app/src/modules/share/__tests__/share-resume-video.test.ts
    - el-templo-app/src/modules/share/__tests__/share-resume-boot-source.test.ts
    - el-templo-app/src/modules/share/__tests__/use-share-video-lost.test.ts
requirements: [VS-04, VS-05, VS-06]
---

# Phase 229 Plan 10: reinicio de Android con video Summary

Si Android cierra la app con la cámara, la galería o el armado del video en curso, al reabrir el alumno cae en Compartir (con su video o con un aviso), nunca en la home; la caché del video se borra al arrancar salvo que haya un video por recuperar.

## Hecho

- `share-resume.ts`: `ResumeSource` con `video-camera`, `video-gallery`, `video-export`; `isVideoSource`; `restoredVideoOf` (exige `pluginId` `TemploVideo`, método `pickVideo`/`recordVideo`, valida con `isPickedVideo`); fábrica interna `createHandoff<T>()` y dos pasamanos (foto sin cambios, video nuevo: `offerRestoredVideo`/`claimRestoredVideo`). El punto guarda solo pieza y fuente (nunca rutas ni cuadro).
- `boot/share-resume.ts`: primero `takeResumePoint()`, después decide; sin punto o con punto de foto o `video-export` → `clearVideoCache()` sin `await` (rechazo y excepción síncrona capturados); `video-camera`/`video-gallery` no limpian. Android escucha `appRestoredResult` y ofrece `restoredVideoOf`; si no se puede escuchar o es iPhone, ofrece `lost`. `video-export` ofrece `export-failed`. Todo el arranque va en `try/catch` con `log.warn`; el punto viejo vence a los 10 minutos y se borra al leerse.
- `SharePage.vue`: `rememberVideo` guarda `video-camera`/`video-gallery` y `clearResumePoint()` en el `finally`; `video-export` antes de `videoState.build(` y borrado después; `claimRestoredVideo` (adopt / `lost()` / `fail('FAILED')` / cancelado nada); `stopRestoredVideo()` en `onBeforeUnmount` (con el `videoState.cleanup()` que ya borraba la caché al salir).
- `useShareVideo`: acción `lost()` con el aviso `videoLost`.

## Commits

- `36f11cfd2` feat(229-10): punto de retorno y pasamanos del video
- `f17f3a123` feat(229-10): reinicio de Android con video: volver a Compartir y limpiar la cache
- `e7b3a38a6` test(229-10): el borrado del punto se busca dentro del armado

## Verificación

- Tarea 1: 2 archivos, 55 tests en verde (22 nuevos; los de la foto sin editar).
- Tarea 2 (5 archivos): 113 en verde. eslint limpio sobre todo lo tocado. `check.sh app`: `app total 13 nuevos 0`.
- Suite entera de la app: 325 archivos, 7484 tests, todo verde.
- Mutaciones (todas revertidas): (1) `restoredVideoOf` sin chequear método: falla 1; (2) `isResumeSource` sin `video-export`: falla 1; (3) el boot limpia siempre: fallan 5 (boot y fuente); (4) el boot no ofrece `export-failed`: falla 1; (5) sin `clearResumePoint()` tras el armado: pasó (test flojo, buscaba en todo el archivo), se corrigió para buscar dentro de `shareVideoPiece` y ahora falla 1. Las dos guardas `closed` del pasamanos son redundantes entre sí: mutar una sola no cambia el comportamiento.

## Tests viejos tocados

- `boot/__tests__/share-resume.test.ts`: el mock del módulo suma los exports nuevos (si no, los imports nuevos fallaban) y `video-cache`; se SUMARON 11 casos, los de la foto sin editar.
- `share-page-source.test.ts` ("lo que se anota es la pieza"): esperaba exactamente 1 `saveResumePoint(`; ahora 3 (foto, video, armado), cada una con `piece` y sin datos de foto ni cuadro.

## Supuestos

- Un resultado `canceled` no muestra nada; el caso de iPhone se reporta como `lost` (no devuelve el video).
- Si `restoredVideoOf` da `video` pero el cuadro ya no se puede leer, `adopt` termina en el aviso `UNREADABLE` (ya existente).

## Casos cubiertos / no cubiertos

- Cubiertos: Android cierra con cámara de video abierta (vuelve con video si lo devuelve, si no con aviso); con galería (Photo Picker); en medio del armado (aviso «No pudimos armar tu video»); iPhone (aviso de elegirlo de nuevo); punto vencido, roto o sin sesión (no traba el arranque); foto sin cambios.
- No cubiertos: nada probado en teléfono real; que Capacitor entregue `appRestoredResult` con la forma del plugin Java (supuesto de los planes 03/04, sin compilar); un `content://` del Photo Picker puede perder permiso tras el reinicio (queda en aviso por `UNREADABLE`/`lost`); si el proceso muere con `captura.mp4` y no se reabre Compartir, se limpia en el arranque siguiente.

## Sin compilar

Nada nativo en este plan.

## Self-Check: PASSED
