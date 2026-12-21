---
phase: 229-video-con-sticker
plan: 03
subsystem: app/native-plugin-android
tags: [capacitor-plugin, android, photo-picker, video-capture]
requires: [229-02]
provides:
  [
    TemploVideoPlugin.java (isAvailable,
    pickVideo,
    recordVideo,
    clearCache),
    VideoFiles,
    VideoProbe,
  ]
affects: [229-04, 229-10]
key-files:
  created:
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/TemploVideoPlugin.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/VideoFiles.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/VideoProbe.java
    - el-templo-app/test/templo-video-android-source.test.ts
requirements: [VS-01, VS-04, VS-05, VS-06]
---

# Phase 229 Plan 03: Android, elegir y grabar Summary

Plugin Java `TemploVideo` con Photo Picker y cámara del sistema, ambos por `startActivityForResult(call, intent, "callback")` + `@ActivityCallback`, cuadro de vista previa y limpieza de caché. Solo devuelve rutas y medidas.

## Hecho

- `VideoFiles` (carpeta `cache/share-video/`, `captura.mp4`, `cuadro.jpg`, `salida.mp4`, `clear` que atrapa todo) y `VideoProbe` (`probe` con rotación aplicada, `writePoster` en `min(1 s, duración/2)`, lado mayor 1920, JPEG 85, `MediaMetadataRetriever` liberado en `finally`).
- `TemploVideoPlugin`: `isAvailable`, `pickVideo` (`onPickResult`), `recordVideo` (`onRecordResult`, permiso `camera` comprobado, `EXTRA_OUTPUT` por FileProvider, `EXTRA_DURATION_LIMIT` 1..30), `clearCache`. `probe` y `writePoster` en un `ExecutorService` de un hilo, apagado en `handleOnDestroy`. Todos los `reject` llevan código de `VIDEO_ERROR_CODES`.
- `test/templo-video-android-source.test.ts` (12 tests): `@CapacitorPlugin(` al comienzo de línea, los dos `startActivityForResult` y sus `@ActivityCallback`, prohibidos (`registerForActivityResult`, `ActivityResultLauncher`, `Base64`/`base64`, `List.of(`, `Map.of(`, `RECORD_AUDIO`), `posterPath` siempre `file://`, extras de grabación, códigos de rechazo válidos y ningún `reject` sin código, `@PluginMethod` solo de la interfaz, `call == null` en los dos callbacks, ejecutor, permiso único.

## Commits

- `7d8a8b3e7` test(229-03): candado de fuente (RED: 10 de 12 fallaban por falta de fuentes; los 2 que pasaban eran los de "no aparece X", vacíos sin fuentes, cubiertos por el test "hay fuentes")
- `22eab34a7` feat(229-03): plugin Android TemploVideo

## Verificación

- `templo-video-android-source` + `templo-video-package`: 2 archivos, 24 tests en verde.
- `javac -proc:none` contra `android-36/android.jar` sobre `VideoFiles.java` y `VideoProbe.java`: `javac-ok`.
- `check.sh app`: `app total 12 nuevos 0`. eslint del test: limpio.
- Suite entera de la app: 314 archivos, 7329 tests, todo en verde (7317 + 12 nuevos), sin ningún rojo.

## Firmas confirmadas contra una fuente

- Capacitor 8.2.0 (`com/getcapacitor/`): `Plugin.startActivityForResult(PluginCall, Intent, String)` (public), `@ActivityCallback` sobre método privado `(PluginCall, ActivityResult)` invocado por reflexión con `setAccessible`, `getPermissionState(String)`, `getContext()`, `handleOnDestroy()` (protected), `PluginCall.resolve()/resolve(JSObject)`, `reject(String, String)`, `reject(String, String, Exception)`, `getFloat(String, Float)` (acepta Integer, Float, Double), `JSObject.put` para `String/boolean/int/long/double`, `@Permission(alias, strings)`, `@CapacitorPlugin(name, permissions)`, `PermissionState.GRANTED`. Modelo: `SharePlugin.java` y `LegacyCameraFlow.java` (`FEATURE_CAMERA_ANY`, `FileProvider.getUriForFile(.., appId + ".fileprovider", ..)`, `PickVisualMediaRequest.Builder().setMediaType(...)`).
- `javap` sobre `activity-1.7.0.aar` de la caché de Gradle: `PickVisualMedia()` con `createIntent(Context, PickVisualMediaRequest)`, `VideoOnly.INSTANCE`, `PickVisualMediaRequest.Builder.setMediaType/build`. El build usa `androidx.activity:activity:1.11.0` (sin `.aar` bajado acá): se asume que las firmas no cambiaron.

## Llamadas nativas NO confirmadas contra una fuente

- `androidx.core.content.FileProvider.getUriForFile(Context, String, File)`: confirmada solo por su uso idéntico en `SharePlugin`/`LegacyCameraFlow`, no con `javap` (`androidx.core` no se inspeccionó). El módulo no declara `androidx.core` directo (llega transitivo por appcompat).
- `Intent.resolveActivity(PackageManager)` y `MediaStore.ACTION_VIDEO_CAPTURE`, `EXTRA_OUTPUT`, `EXTRA_DURATION_LIMIT`: el `android.jar` se usa para `VideoProbe` pero el plugin entero NO se compiló (depende de Capacitor y androidx, sin jar local); las constantes son las del SDK de Android conocidas de memoria, usadas igual en `LegacyCameraFlow` salvo `ACTION_VIDEO_CAPTURE`/`EXTRA_DURATION_LIMIT`.
- `ClipData.getItemCount()/getItemAt(0).getUri()`, `PackageManager.hasSystemFeature`: API estándar de Android, no revisada contra el jar.
- Que `Intent.resolveActivity` devuelva algo en Android 11+ con `<queries>` (se agregó en el plan 02, sin probar en teléfono).

## Sin compilar

`TemploVideoPlugin.java` queda sin compilar hasta el workflow del plan 07 o el primer build de tiendas (los imports se revisaron a mano uno por uno). `VideoFiles` y `VideoProbe` compilan con `javac` solos.

## Supuestos

- `maxSeconds` se lee con `getFloat` (no `getInt`, que devuelve el default si JavaScript manda un número no entero); redondeado y acotado a 1..30, 30 por defecto.
- `onRecordResult` borra `captura.mp4` solo si cancelan y el archivo está vacío; si pesa algo se deja (la limpia el plan 10).
- `isAvailable` y `clearCache` también atrapan excepciones (`FAILED` / sin rechazo).
- El plan no pedía `saveInstanceState`/`restoreState`: la ruta de `captura.mp4` es fija. Para `pickVideo` tras un reinicio, el `content://` del Photo Picker puede perder permiso si el proceso muere antes de armar (cubierto por el aviso del plan 10).

## Desvíos

Ninguno: el plan se ejecutó como estaba escrito.

## Para el plan siguiente

- `source` de `pickVideo` es el `content://` del Photo Picker (o `file://` si viene de la cámara); Media3 en el plan 04 debe aceptar ambos con `MediaItem.fromUri(Uri.parse(source))`.
- `VideoFiles.outputFile` y `VideoFiles.dir` ya existen para `salida.mp4`. `VideoFiles`/`VideoProbe` son de paquete (sin `public`).
- Un solo `ExecutorService` ya existe en el plugin, para probe/poster; el armado debe usar su propio hilo (Transformer exige un hilo con Looper).

## Self-Check: PASSED
