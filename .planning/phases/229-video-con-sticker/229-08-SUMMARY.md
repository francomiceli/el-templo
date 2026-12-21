---
phase: 229-video-con-sticker
plan: 08
subsystem: app/share
tags: [video, sticker, composable, share-flow]
requires: [229-01, 229-07]
provides:
  [
    composePieceSticker,
    canvasToPngBlob,
    video-cache,
    useShareVideo,
    sendVideo,
    runShareVideo,
  ]
affects: [229-09, 229-10]
key-files:
  created:
    - el-templo-app/src/modules/share/video-cache.ts
    - el-templo-app/src/modules/share/useShareVideo.ts
    - el-templo-app/src/modules/share/send-video.ts
    - el-templo-app/src/modules/share/__tests__/compose-piece-sticker.test.ts
    - el-templo-app/src/modules/share/__tests__/use-share-video.test.ts
    - el-templo-app/src/modules/share/__tests__/send-video.test.ts
    - el-templo-app/src/modules/share/__tests__/share-video-source.test.ts
    - el-templo-app/src/modules/share/__tests__/video-cache.test.ts
  modified:
    - el-templo-app/src/modules/share/compose-piece-card.ts
    - el-templo-app/src/utils/canvas-compose.ts
    - el-templo-app/src/modules/share/share-flow.ts
    - el-templo-app/src/modules/share/__tests__/share-flow.test.ts
requirements: [VS-02, VS-03, VS-04, VS-05]
---

# Phase 229 Plan 08: sticker, composable y envio del video Summary

Toda la logica de JavaScript del video, sin pantalla: sticker PNG transparente, `useShareVideo` que nunca rechaza (con reloj propio de 130 s), `sendVideo` y `runShareVideo` (`media: 'video'`).

## Hecho

- `composePieceSticker`: superficie `{ photo: true }`, sin fondo ni foto; el recorrido de elementos se extrajo a `drawElements`, compartido con `composePieceCard` (sin duplicar el `switch`). `canvasToPngBlob` en `canvas-compose.ts`.
- `video-cache.ts`: `writeSticker`, `readPoster` (con `normalizeFileUri`), `clearVideoCache` (no rechaza; en web nada).
- `useShareVideo(overrides)`: contrato del plan completo; contador de generacion; cada accion en `try/catch` que termina en `fail(videoErrorCodeOf(err))`; `build` con reloj de 130 s que llama `plugin.cancel()` y deja aviso `TIMEOUT`; `cleanup()` cancela, resetea y llama `clearCache` sin esperar.
- `sendVideo` (`Share.share({ text, files: [uri] })`; sin respaldo) y `runShareVideo` (`runGesture` con `look = { media: 'video' }`, `watchAndroidLeave` por defecto).

## Commits

- `424de82c1` feat(229-08): sticker transparente del video
- `70f7a7d5b` feat(229-08): composable useShareVideo y cache del video
- `cc06323d5` feat(229-08): sendVideo y runShareVideo con media video

## Verificacion

- Tarea 1 (5 archivos del compositor): 121 tests en verde, los viejos sin editar.
- Tarea 2 y 3 (8 archivos: composable, fuente, envio, flujo, foto, send-image, share-api): 167 en verde.
- Suite entera de la app: 321 archivos, 7425 tests, todo verde, sin ningun rojo.
- eslint sobre los archivos tocados: limpio (se arreglo un import sin uso en el test del sticker).
- `check.sh app`: `app total 13 nuevos 1` (ver desvios).
- Mutaciones (todas revertidas): (1) el sticker pinta el fondo, falla el test del sticker; (2) reloj sin el tope de 130 s, falla el test del reloj; (3) `runShareVideo` sin `media: 'video'`, fallan 2 tests; (4) `cleanup` sin `clearCache`, falla 1 test.

## Supuestos

- `useShareVideo` acepta `Partial<ShareVideoDeps>` y completa con los reales.
- Elegir un video nuevo que falla deja el anterior intacto (solo se reemplaza en exito).
- `adopt` y los dos pickers comparten `acquire`; si ya hay `picking` o `building`, devuelven false.
- El permiso de camara negado se traduce a `PERMISSION` lanzando `{ code: 'PERMISSION' }` adentro del mismo `try/catch`.
- `writeSticker` usa `blobToBase64` (el sticker es imagen fija, no el video).

## Desvios

- **`check.sh app` da `nuevos 1`, no 0:** `video-cache.ts: TS2307 Cannot find module '@capacitor/filesystem'`. Es ambiental: el paquete esta declarado en `package.json` pero no instalado en este `node_modules` (el mismo error esta en la base para `send-image.ts`). Se redujo a una sola importacion dinamica (`loadFs`). En CI, con el paquete instalado, no deberia aparecer. El orquestador decide si lo suma a la base.
- Se agrego `video-cache.test.ts` (no estaba en la lista de archivos) para `normalizeFileUri`.

## Para el plan siguiente

- `useShareVideo` expone `supported`, `video`, `poster`, `picking`, `building`, `percent`, `notice`; el poster es una data URL que se pasa a `composePieceCard` como `photo`.
- Flujo de compartir: `composePieceSticker(card, invite)` -> `build(sticker)` -> `runShareVideo({ key, uri: composed.uri, text })`.
- Llamar `cleanup()` al salir de Compartir. `useSharePhoto.ts`, `send-image.ts` y `SharePage.vue` siguen intactos.

## Sin compilar

Nada nativo en este plan.

## Self-Check: PASSED
