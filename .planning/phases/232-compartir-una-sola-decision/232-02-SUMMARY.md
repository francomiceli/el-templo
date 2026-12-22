---
phase: 232-compartir-una-sola-decision
plan: 02
subsystem: share
tags: [plugin-nativo, android, ios, galeria, permisos, sticker]
requires: ["232-01"]
provides:
  [
    PickedPhoto,
    PickedMedia,
    isPickedPhoto,
    mediaFeaturesOf,
    "TemploVideo.pickMedia",
    "TemploVideo.saveImage",
  ]
key-files:
  created:
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/PhotoPrep.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/GallerySaver.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/androidTest/java/com/eltemplo/video/PhotoAndGalleryTest.java
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoPhotos.swift
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Tests/TemploVideoPluginTests/TemploVideoPhotosTests.swift
  modified:
    - el-templo-app/src/modules/share/video-types.ts
    - el-templo-app/src/modules/share/useShareVideo.ts
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/TemploVideoPlugin.java
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/VideoFiles.java
    - el-templo-app/src-capacitor/android/app/src/main/AndroidManifest.xml
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoPlugin.swift
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoFiles.swift
    - el-templo-app/src-capacitor/ios/App/App/Info.plist
requirements: [D-05, D-09]
---

# Fase 232, plan 02: galería única y guardado del sticker (nativo)

`pickMedia` abre una sola galería para fotos y videos y `saveImage` deja el PNG del sticker en las fotos del teléfono, en Android y en iPhone. La app todavía no usa ninguno (planes 03 y 04).

## Hecho

- **Contrato.** `PickedPhoto`, `PickedMedia`, `MediaFeatures`, `isPickedPhoto`, `mediaFeaturesOf`, `pickMedia` y `saveImage`. No se suman códigos de error.
- **D-09 Android.** `ImageAndVideo`. La foto se endereza, queda con el lado mayor en 1920 como máximo, se aplana sobre blanco y sale en `share-video/foto.jpg` (JPEG 85), con el mismo tope de 60 s que el video.
- **D-09 iPhone.** `PHPickerFilter.any(of: [.images, .videos])`. Se pregunta primero por imagen (una Live Photo entra como foto). ImageIO, sin abrir la foto entera.
- **D-05.** Copia del PNG tal cual, solo desde la caché de la app, con el nombre limpiado. Android 10 o más sin permiso (`IS_PENDING`, borra la fila si falla), Android 7 a 9 pide escritura al tocar, iPhone pide solo agregar.
- **Info.plist.** El texto de agregar fotos ya no dice que la app no guarda nada.

## Commits

- `c80b70cee` contrato y Android
- `c292b8ab5` iPhone
- docs: este resumen

## Verificación

- Los seis archivos del `<verify>` de la tarea 2: **128 tests, 128 en verde**.
- Suite entera de la app: **328 archivos, 7791 tests en verde**.
- Tipos: **13 errores**, los de la base (ver desvío 1).
- Los candados se vieron en rojo antes de escribir el código (Android: 14 casos en el archivo de fuente y 1 en el del paquete; iPhone y plist: 10).

### Compilación de Android (javac, en una carpeta temporal fuera del repo)

| Qué                                                     | Contra qué                                                                                                                                                                                                                                                                 | Resultado   |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `PhotoPrep`, `GallerySaver`, `VideoFiles`, `VideoProbe` | solo `android.jar` 34 y 36 como classpath de arranque                                                                                                                                                                                                                      | sin errores |
| `TemploVideoPlugin` y los cuatro de arriba              | `android-36/android.jar`, androidx reales de la caché de Gradle (activity 1.11.0, appcompat 1.7.1, core 1.17.0 y sus dependencias), Capacitor 8.2.0 por `-sourcepath`, **stubs propios** de `VideoComposer` (Media3 no está en el disco) y de `com.getcapacitor.android.R` | sin errores |
| `PhotoAndGalleryTest`                                   | `android-34/android.jar` y **stubs propios** de JUnit y `androidx.test`                                                                                                                                                                                                    | sin errores |

Mutaciones de compilación (en copias): un símbolo inventado en `PhotoPrep`, otro en `GallerySaver` y dos en `TemploVideoPlugin` dieron `cannot find symbol`, así que el compilador sí mira esos archivos.

## Sin compilar

**Android:** no quedó ningún `.java` sin pasar por `javac`, pero **no se corrió Gradle, ni la fusión de manifiestos, ni un solo test instrumentado**. Métodos nuevos, compilados como dice la tabla y nunca ejecutados: `pickMedia`, `onPickMediaResult`, `pickerIntent`, `pickedUri`, `saveImage`, `onStoragePermission`, `writeImage`, `cacheFile`, `plainPath`, `videoData`, `photoData`, `describeVideo`, `describePhoto`, `describeUnknown`, `describe` (cambiado), `replaceWorkers` (cambiado), `discardPoster` (cambiado), `VideoFiles.photoFile`, `PhotoPrep.prepare/decodeModern/decodeLegacy/open/orientationOf/straighten/onWhite/scaleFor`, `GallerySaver.save/safeName/copy/saveWithMediaStore/saveToPublicFolder`.

**Swift: todo lo nuevo está sin compilar** (acá no hay Xcode): `pickVideo` (cambiado), `pickMedia`, `presentLibrary`, `saveImage`, `isAvailable` (cambiado), `picker(_:didFinishPicking:)` (cambiado), `loadPhoto`, `TemploVideoFiles.cachesDirectory/isCacheFile/photoURL/directory` (cambiado), `TemploVideoPhotos.prepare/onWhite/fileName/savePNG`, y `TemploVideoPhotosTests.swift` entero. Se releyó contra la fuente de Capacitor 8.2.0 (`resolve`, `reject`, `getString`, `saveCall`, `releaseCall`). Las firmas de Photos e ImageIO no se pudieron contrastar contra nada en el disco.

El workflow «Prueba nativa del video» corre recién cuando Franco suba la rama.

## Desvíos

1. **[Regla 3] `useShareVideo.ts`, fuera de `files_modified`.** Sumar `pickMedia` y `saveImage` a la interfaz rompía los tipos de dos plugins falsos de `use-share-video.test.ts` (15 errores contra 13). `ShareVideoDeps.plugin` ahora es `Omit<TemploVideoPlugin, 'pickMedia' | 'saveImage'>`: pide solo lo que usa, y ese test no se tocó.
2. **[Regla 2] `replaceWorkers` vuelve a encolar lo pendiente.** El guardado corre en el hilo de trabajo; si el reloj cortaba una lectura colgada, `shutdownNow` se llevaba el guardado en espera y su promesa quedaba abierta.
3. **`describe` recibe el trabajo y después los archivos** (`describe(call, work, File...)`). Con tipo desconocido el trabajo puede dejar cualquiera de los dos, así que hay un tercer llamador (`describeUnknown`). El parámetro y `discardPoster` conservan el nombre «poster» porque un candado viejo los nombra.
4. `compose` usa `plainPath`, la misma conversión de ruta que `saveImage`, para no repetirla.
5. En iPhone la foto también se aplana sobre blanco (el plan lo decía para Android).
6. Casos de test de más: el camino de Android 7 y 8 (`decodeLegacy`) corre en el emulador, y en iPhone `fileName` e `isCacheFile`.

## Tests viejos cambiados

Solo los que nombra el plan:

- `templo-video-android-source.test.ts`: `APP_METHODS` y «seis» a «ocho», cuenta de `@ActivityCallback` a 3 (con `onPickMediaResult` en la misma lista del caso) y el caso de permisos a dos, nombrados.
- `templo-video-package.test.ts`: el caso de permisos del manifiesto.
- `templo-video-ios-source.test.ts`: lista de métodos, `PHPickerFilter` (ahora solo se prohíbe `all`) y `requestAuthorization` (solo `.addOnly`, solo en `TemploVideoPhotos.swift` o el plugin).

## Supuestos

- `ImageDecoder` informa las medidas ya giradas según EXIF, y la miniatura de ImageIO no agranda. Los dos casos los comprueban los tests nativos, que todavía no corrieron.
- La librería de la cámara (`ioncamera-android`, no está en el disco) no declara `WRITE_EXTERNAL_STORAGE` con otro `maxSdkVersion`. Si lo hiciera, falla la fusión de manifiestos y se ve en el paso «Build whole app» del workflow.
- En Android 7 a 9 el plugin de cámara no cambia de comportamiento: su alias de galería pide lectura y escritura declaradas, y solo está la escritura (leído en su fuente).
- El nombre vacío queda como `sticker`, con tope de 80 caracteres. En Android 7 a 9 no se pisa un archivo anterior (`-2`, `-3`).

## Para el plan 03

`foto.jpg` se reutiliza: la elección siguiente la sobrescribe y, en Android, también la borra si falla. Conviene cargar la foto en memoria apenas llega y no depender de la ruta (el WebView además puede cachearla por URL).

## Sin comprobar (teléfono real)

Galería única y Live Photo, foto HEIC y de 48 MP, el permiso de iPhone y el de Android 7 a 9, y que el PNG guardado conserve la transparencia en la app de fotos y en una historia.

## Known Stubs

Ninguno. `pickMedia` y `saveImage` quedan sin usar desde la app a propósito: los conectan los planes 03 y 04.

## Self-Check: PASSED

Los archivos creados y los commits `c80b70cee` y `c292b8ab5` existen.
