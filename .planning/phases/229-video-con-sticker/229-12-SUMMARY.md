---
phase: 229-video-con-sticker
plan: 12
subsystem: app/share + native-plugin
tags: [video, timeout, android, ios, notices]
requires: [229-11]
key-files:
  modified:
    - el-templo-app/src/modules/share/useShareVideo.ts
    - el-templo-app/src/modules/share/__tests__/use-share-video.test.ts
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/java/com/eltemplo/video/TemploVideoPlugin.java
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoPlugin.swift
    - el-templo-app/test/templo-video-android-source.test.ts
    - el-templo-app/test/templo-video-ios-source.test.ts
requirements: [VS-01, VS-04]
---

# Phase 229 Plan 12: huecos de la verificación Summary

Tope de espera nativo (60 s) al leer el video recién elegido en Android e iPhone, aviso genérico si falla el sticker y aviso de «sin cámara» antes de pedir el permiso. Trabajo de cierre sobre la sección 7 de `229-VERIFICATION.md`.

## Hecho

1. **Espera sin corte (punto 1).**
   - Android (`TemploVideoPlugin.describe`): constante `PREPARE_TIMEOUT_MS = 60000L`, un solo lugar. El reloj (`ScheduledExecutorService` propio) se agenda dentro de `describe`, que solo se llama desde `onPickResult` y `onRecordResult`, o sea cuando el alumno ya eligió. Trabajo y reloj compiten por un `AtomicBoolean settled` (`compareAndSet`): el que llega primero cierra la llamada, el otro no hace nada. Al vencer: `job.cancel(true)`, se reemplaza el hilo de trabajo (el viejo puede seguir colgado en `MediaMetadataRetriever`), se borra `cuadro.jpg` parcial y se rechaza `UNREADABLE`. Un trabajo tardío no resuelve; borra el cuadro solo si nadie eligió otro video después (contador `describeCount`). Se usa el código existente `UNREADABLE` (texto «No pudimos leer ese video. Probá con otro o seguí con una foto.»): no hay código nuevo, ni contrato ni textos nuevos.
   - iPhone (`TemploVideoPlugin.swift`): constante `prepareTimeoutSeconds = 60`. `beginPrepare()` arranca un `DispatchWorkItem` en main desde los dos delegados (`picker(_:didFinishPicking:)` y `didFinishPickingMediaWithInfo`), nunca al presentar. Se guarda el `Progress` de `loadFileRepresentation`; `expirePrepare` lo cancela, limpia `pendingCall` y rechaza `UNREADABLE`. Una `prepareToken` hace que un resultado que llega tarde (copia terminada después del corte) se ignore en `settle` y borre lo que dejó (`discard`), salvo que ya haya empezado otra preparación. Una sola resolución: `settle` ya exigía `pendingCall` y ahora también la marca.
   - App: confirmado que `acquire` captura el rechazo `UNREADABLE`, baja `picking` y deja el aviso; el alumno puede elegir otro video o seguir con foto o fondo (test nuevo). **Reloj de respaldo en JavaScript: NO sumado.** JavaScript solo ve la promesa de `pickVideo`, que se resuelve recién al terminar elección más lectura; no hay evento «ya eligió», así que un reloj de JS correría con el selector abierto.
2. **Aviso del sticker (punto 2).** `build()` atrapa el error de `writeSticker` y deja `FAILED` («No pudimos armar tu video…»). `videoErrorCodeOf` no se tocó (sigue sirviendo a errores de plugin sin código).
3. **Grabar sin cámara (punto 3).** Android ya rechazaba `NO_CAMERA` si falta `FEATURE_CAMERA_ANY` o `resolveActivity` da null, y el manifiesto ya declara `<queries>` de `VIDEO_CAPTURE`; iPhone ya rechazaba `NO_CAMERA` con `isSourceTypeAvailable(.camera)`. Faltaba que la app lo mostrara: `record()` ahora llama `plugin.isAvailable()` (existente, sin método nuevo) antes de pedir el permiso de cámara y avisa «no encontramos una cámara»; si `isAvailable` falla se sigue como antes. La opción «Grabar» no se oculta.

## Commits

- `6157f911c` fix(229-12): aviso genérico si falla el sticker y aviso de «sin cámara» antes del permiso
- `2676b33a5` fix(229-12): tope de espera nativo en Android al leer el video elegido
- `597997975` fix(229-12): tope de espera en iPhone al preparar el video elegido
- `ac7a14886` test(229-12): candado de «sin cámara» en Android
- docs(229-12): resumen del plan 12 y sección 7 de la verificación

## Verificación

- Suite de la app: 325 archivos, **7498 tests, 0 rojos** (7485 + 13 nuevos: 4 JS, 5 Android de fuente, 4 iPhone de fuente).
- `check.sh app`: `app total 13 nuevos 0`. eslint de los 6 archivos tocados: limpio.
- `javac` (Android): `VideoComposer`, `VideoFiles`, `VideoProbe` y `TemploVideoPlugin.java` juntos, contra `android-36/android.jar`, Media3 1.11.2 (jars del scratchpad), `androidx.activity` 1.11, código fuente de Capacitor 8.2.0 por `-sourcepath` y los dos stubs de androidx (`AppCompatActivity`, `FileProvider`): **sin errores en los archivos del plugin**. Comprobado que el compilador atribuye el archivo (una mutación a `incrementAndGetX` dio error en la línea).
- Mutaciones honestas (todas revertidas, `git status` limpio): sin el `catch` del sticker falla el test del sticker; sin la consulta `hasCamera` falla el de «sin cámara»; sin `job.cancel(true)` falla el de Android «al vencer corta…»; con el `compareAndSet` del trabajo anulado falla el de Android «se cierra una sola vez»; sin `prepareProgress?.cancel()` falla el de iPhone «guarda el Progress…»; sin el chequeo de marca en `settle` falla el de iPhone «un resultado tardío…».
- Un test existente de iPhone se ajustó en una línea (`self.ingest(url, moving: false, token: token)`).

## Sin compilar

**Swift nuevo, todo sin compilar**: `beginPrepare`, `endPrepare`, `expirePrepare`, el `settle` con `token`/`stale`, `fail` con `token`/`stale`, `ingest(_:moving:token:)`, el `Progress` y las dos llamadas a `beginPrepare()`. Riesgo de romper el workflow: bajo a medio-bajo. Lo que más me preocupa por orden: (a) `settle(_ token: Int? = nil, stale: (() -> Void)? = nil, _ block:)` con cierre final: debería resolver bien porque `stale` lleva etiqueta; (b) el resultado de `loadFileRepresentation` se asigna a `let progress` (es `Progress`, no opcional); (c) `DispatchWorkItem { [weak self] in ... }` sin parámetros. Todo copia el estilo ya compilado (mismas colas, `[weak self]`, `try?` sin resultado). El XCTest y `VideoComposerTest` no se tocaron: el corte por tiempo necesita red o iCloud y no entra como caso chico sin dependencias.

## Supuestos

- Tope de 60 s para las dos plataformas (constante por plataforma, no compartida porque el contrato no pasa este número).
- `UNREADABLE` y no `TIMEOUT` para el corte: `TIMEOUT` dice «tardó demasiado en armarse», que describe otra etapa.
- Si el cierre de Android llega tarde y ya eligieron otro video, no se borra nada (evita borrar el cuadro nuevo); queda como máximo un cuadro huérfano hasta la limpieza al salir.
- En iPhone el tope también cubre el camino de la cámara (sin `Progress`, solo el reloj): ahí la mudanza del archivo es rápida y el tope es red de seguridad.

## Desvíos

- Ninguno respecto del pedido. Dos comandos largos (un `find /` y la suite entera) los pasó el sistema a segundo plano por pasar los 120 s por defecto; los esperé hasta que terminaron y no dejaron cambios.

## Para el workflow / UAT

- Mirar primero errores de `TemploVideoPlugin.swift` (líneas de `settle`, `ingest`, `picker`).
- En teléfono: elegir un video de iCloud sin conexión (debería avisar a ~1 minuto y dejar seguir con foto) y tocar «Grabar» en una tableta sin cámara.

## Known Stubs

Ninguno.

## Self-Check: PASSED
