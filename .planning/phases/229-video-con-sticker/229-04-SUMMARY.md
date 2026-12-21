---
phase: 229-video-con-sticker
plan: 04
subsystem: app/native-plugin-android
tags: [media3, transformer, android, instrumented-test]
requires: [229-03]
provides:
  [
    VideoComposer.java,
    compose/cancel/progress en TemploVideoPlugin,
    VideoComposerTest.java,
    muestras mp4,
  ]
affects: [229-07, 229-08]
key-files:
  created:
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/VideoComposer.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/androidTest/java/com/eltemplo/video/VideoComposerTest.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/androidTest/assets/muestra-horizontal.mp4
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/androidTest/assets/muestra-sin-audio.mp4
  modified:
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/TemploVideoPlugin.java
    - el-templo-app/test/templo-video-android-source.test.ts
requirements: [VS-02, VS-04, VS-07]
---

# Phase 229 Plan 04: Android, armado con Media3 Summary

`VideoComposer` arma un MP4 vertical H.264 + AAC con el sticker encima usando Media3 Transformer 1.11.2; el plugin suma `compose`, `cancel` y el evento `progress`; hay un test instrumentado de 8 casos con dos videos de muestra.

## Hecho

- `VideoComposer` (sin `com.getcapacitor`): `start` (cualquier hilo, `AtomicBoolean` prendido de forma síncrona, `BUSY` por el hilo principal), `cancel` (cualquier hilo, post al principal), `isBusy`. Hilo de fondo propio por armado para borrar la salida previa, `decodeFile` del sticker, `VideoProbe.probe` y `createScaledBitmap` (también en el reintento a 720x1280). El hilo principal solo crea, arranca, consulta (`getProgress` cada 250 ms) y cancela el Transformer. Reintento único 1080x1920 5 Mbps → 720x1280 3 Mbps ante `ENCODER_INIT_FAILED`, `ENCODING_FAILED` y `ENCODING_FORMAT_UNSUPPORTED`; segundo fallo → `ENCODER`; `DECODING_FORMAT_UNSUPPORTED` e `IO_FILE_NOT_FOUND` → `UNREADABLE`; resto → `FAILED`. Tiempo máximo con `postDelayed`; `onCompleted` exige salida existente con más de 0 bytes.
- `TemploVideoPlugin`: `load()` crea el compositor; `compose` (acota `maxDurationMs` 1000..30000 y `timeoutMs` 1000..300000, acepta `stickerPath` con o sin `file:`, devuelve `uri` siempre `file://`), `cancel` (siempre resuelve), `handleOnDestroy` cancela el armado. `FLAG_KEEP_SCREEN_ON` se prende y apaga con `runOnUiThread`.
- `VideoComposerTest`: 8 casos (armado completo con pistas/ftyp-moov-sin-moof/magenta en el centro y no en la esquina; recorte a 1500 ms; sin audio; archivo ilegible; cancelar; tiempo máximo con 1 ms; `BUSY`; cancel desde un `Thread` de fondo con `UncaughtExceptionHandler` y un segundo cancel tardío). Muestras: `muestra-horizontal.mp4` (3 s, 640x360, baseline, AAC 440 Hz, 79 153 bytes) y `muestra-sin-audio.mp4` (2 s, 360x640, 32 045 bytes), comprobadas con `ffprobe`.
- `templo-video-android-source.test.ts`: de 12 a 24 tests (los 12 nuevos cubren las reglas del plan: sin `com.getcapacitor`, nombres fijos, códigos de `onError` dentro de `VIDEO_ERROR_CODES`, `transformer.cancel()` y `getProgress` una sola vez, `cancel()` con post, seis `@PluginMethod` exactos, `notifyListeners("progress"`, `FLAG_KEEP_SCREEN_ON` dos veces, lectura de milisegundos sin `getLong`/`getInt`).

## Commits

- `56e818c8d` feat(229-04): VideoComposer
- `60e29cbb7` feat(229-04): compose, cancel y avance en el plugin (incluye el test de fuente ampliado)
- `f1660483c` test(229-04): test instrumentado y muestras

## Verificación

- `templo-video-android-source` + `templo-video-package`: 36 tests en verde (24 + 12).
- Suite entera de la app: 314 archivos, 7341 tests, todo en verde (7329 + 12 nuevos), sin ningún rojo.
- `check.sh app`: `app total 12 nuevos 0`. eslint del test: limpio.
- Mutación: quitar el post de `VideoComposer.cancel()` hace fallar "el Transformer se toca solo desde el hilo principal"; restaurado.
- ffprobe: ambas muestras H.264 baseline `yuv420p`, 79 153 y 32 045 bytes (< 300 KB).

## Qué se compiló con javac y qué no

Jars de Media3 1.11.2 de `/tmp/claude-1000/s/245005983104/scratchpad/m3/` (`tr`, `ef` extraídos del plan del orquestador) más `common/classes.jar`, `annot/exp` y `annot/annotation-jvm`, que bajé de Google Maven al scratchpad porque `media3-common` no estaba en disco (`MediaItem`, `MimeTypes`, `Effect`, `AudioProcessor`, `UnstableApi`); guava 31.1 del SDK y `android-36/android.jar`.

- COMPILADO sin errores: `VideoComposer.java` junto con `VideoFiles` y `VideoProbe` (todas las llamadas a Media3 resueltas contra los jars reales).
- COMPILADO sin errores en mis líneas: `TemploVideoPlugin.java` contra el código fuente real de Capacitor 8.2.0 (`-sourcepath`) y dos stubs mínimos propios de `AppCompatActivity` y `FileProvider` (no hay jars de androidx.appcompat/core). Comprobado que el compilador atribuye mi archivo: una mutación de `getDouble` apareció como error.
- COMPILADO: `VideoComposerTest.java` contra junit 4.13.2 (el de la distribución de Gradle) y stubs propios de `AndroidJUnit4` e `InstrumentationRegistry`.
- NO compilado ni ejecutado: nada de esto corrió. El test instrumentado, el comportamiento de hilos real y el armado quedan para el workflow del plan 07. Gradle y el empaquetado del módulo no se probaron.

## Firmas de Media3 sin confirmar

Ninguna: todas las firmas usadas se confirmaron con `javap` y además compilaron: `Transformer.Builder(Context)`, `setVideoMimeType`, `setAudioMimeType`, `setEncoderFactory`, `addListener`, `build`; `Transformer.start(Composition, String)`, `getProgress(ProgressHolder)`, `cancel()`, `PROGRESS_STATE_AVAILABLE`; `Transformer.Listener.onCompleted/onError`; `ProgressHolder.progress`; `EditedMediaItem.Builder.setEffects`; `Effects(List, List)`; `EditedMediaItemSequence.withAudioAndVideoFrom`; `Composition.Builder(EditedMediaItemSequence, ...)`, `setHdrMode`; `OverlayEffect(List<TextureOverlay>)`; `BitmapOverlay.createStaticBitmapOverlay(Bitmap)`; `Presentation.createForWidthAndHeight`; `FrameDropEffect.createDefaultFrameDropEffect(float)`; `DefaultEncoderFactory.Builder`; `VideoEncoderSettings.Builder.setBitrate`; `MediaItem.Builder.setUri/setClippingConfiguration`; `MimeTypes.VIDEO_H264/AUDIO_AAC`; los cinco códigos de `ExportException` y `ExportResult.width/height/fileSizeBytes`.

Lo que no se pudo confirmar en esta máquina: el comportamiento en ejecución (p. ej. que `Transformer.cancel()` no dispare `onError` y que libere el pipeline de GL antes de volver), la compatibilidad de `androidx.activity` real y de `androidx.test` (stubs propios), y que R8 no rompa Media3.

## Desvíos y supuestos

- **`ExportResult.durationMs` está deprecado en 1.11.2** (aviso de `javac`). Se usa `approximateDurationMs` (confirmado con `javap`) y, si no es positivo, `min(duración del video, maxDurationMs)`. Cambia el plan en una línea, sin cambiar el contrato.
- **Bitmaps y `transformer.cancel()`**: tras cancelar o cortar por tiempo NO se recicla el bitmap del sticker (el GL puede seguir usándolo mientras libera); se suelta la referencia y lo recoge el GC. Se recicla en éxito, error del Transformer y errores de preparación. Se aparta del «recicla los bitmaps» del plan solo en ese camino.
- **`PluginCall.getLong` solo acepta `Long`** (un `30000` que manda JavaScript llega como `Integer` y devolvería el valor por defecto) y `getInt` solo `Integer`: se lee con `getDouble` (acepta Integer/Float/Double) y `getLong` de respaldo, con tope.
- **Test de fuente viejo**: el filtro de "ningún `reject(...)` sin código" ahora acepta también `reject(message, code)` (el código viene de `VideoComposer`, validado por el test nuevo de `VIDEO_ERROR_CODES`). Es una línea de un test del plan 03.
- Preparación: si llega un `cancel` o el tiempo máximo mientras se prepara (aún no hay Transformer) se anota y se informa al terminar la preparación (como pide el plan); una lectura colgada de `MediaMetadataRetriever` no se corta antes.
- `compose` no limpia la pantalla encendida ante `BUSY` (otro armado sigue en curso).
- Dos commits en vez de tres: el test de fuente cubre `VideoComposer` y el plugin juntos, y quedó con el commit del plugin.
- El hook de pre-commit (lint-staged) hizo su propio stash de respaldo al commitear; sin efecto sobre el árbol.

## Para el plan siguiente

- El plan 07 corre `VideoComposerTest` en emulador. Si el codificador no soporta 1080x1920, el test fallará en la afirmación de medidas pero registrará `medidas de salida WxH` en el log; el respaldo a 720x1280 también la cumple.
- Los jars de inspección quedaron en `/tmp/claude-1000/s/245005983104/scratchpad/m3/` y el compilado de prueba en `.../javac-out*`: no son del repo.
- `VideoComposer`, `Listener` y `Result` son de paquete (sin `public`); el test está en el mismo paquete.

## Known Stubs

Ninguno.

## Self-Check: PASSED
