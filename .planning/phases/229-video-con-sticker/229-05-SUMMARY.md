---
phase: 229-video-con-sticker
plan: 05
subsystem: app/native-plugin-ios
tags: [avfoundation, coreimage, ios, xctest]
requires: [229-04]
provides:
  [
    TemploVideoComposer.swift,
    TemploVideoFiles.swift,
    TemploVideoComposerTests.swift,
    muestras mp4 de iOS,
    templo-video-ios-source.test.ts,
  ]
affects: [229-06, 229-07]
key-files:
  created:
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoComposer.swift
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoFiles.swift
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Tests/TemploVideoPluginTests/TemploVideoComposerTests.swift
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Tests/TemploVideoPluginTests/Fixtures/muestra-horizontal.mp4
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Tests/TemploVideoPluginTests/Fixtures/muestra-sin-audio.mp4
    - el-templo-app/test/templo-video-ios-source.test.ts
requirements: [VS-02, VS-04, VS-07]
---

# Phase 229 Plan 05: iOS, armado con AVFoundation Summary

`TemploVideoComposer` arma un MP4 vertical H.264 + AAC con el sticker encima usando `AVMutableVideoComposition(asset:applyingCIFiltersWithHandler:)` y `AVAssetExportSession`; hay un XCTest de 8 casos con las mismas muestras que Android. Todo el Swift quedó SIN compilar.

## Hecho

- `TemploVideoFiles` (enum sin casos): `directory()` (`<caché>/share-video/`, la crea), `pickedURL(ext:)`, `posterURL()`, `outputURL()`, `clear()` (atrapa todo). Se sumaron dos ayudas para el plugin del plan 06: `fileURL(from:)` (acepta ruta suelta o `file://`, con o sin caracteres escapados) y `uriString(_:)` (siempre `file://…`).
- `TemploVideoComposer` (`final class`, sin Capacitor): `compose`, `cancel`, `isBusy`, `ComposerError` (seis códigos) y `Composed` según el plan.
  - Estado de un armado en un objeto `Run` que solo se toca desde el hilo principal. `compose` y `cancel` saltan a `DispatchQueue.main` (o corren directo si ya están ahí) antes de tocar nada. Preparación (lectura del video y del sticker) síncrona en el principal: es solo leer la cabecera del MP4.
  - Recorte «cover»: dentro del handler se escala `request.sourceImage` con `max(ancho/anchoFuente, alto/altoFuente)` usando el `extent` real de la imagen de entrada (no la medida de la pista), se centra, se recorta y se le pone el sticker (escalado a ancho × alto) con `composited(over:)`.
  - Color SDR fijo (`ITU_R_709_2` en primarios, transferencia y matriz), `frameDuration` 1/30, `renderSize` = medida del intento.
  - Intento 1: 1080×1920 con `AVAssetExportPreset1920x1080`; si la sesión termina en `.failed`, borra la salida parcial y reintenta UNA vez a 720×1280 con `AVAssetExportPreset1280x720`; segundo fallo → `ENCODER`.
  - Avance con `Timer` (modo `.common`, cada 0,25 s); tiempo máximo con `DispatchWorkItem` en el principal; ambos llaman al mismo `stop(reason:)`, que registra el motivo (el primero manda) y llama `cancelExport()`. El resultado se entrega cuando la sesión avisa que terminó, así nunca queda un armado nuevo pisando una salida que todavía se está cancelando. Con motivo de corte registrado, el resultado es siempre `CANCELED` o `TIMEOUT` (aunque la sesión haya terminado bien) y se borra la salida.
  - Resultado bueno: medidas, duración y peso leídos del archivo de SALIDA.
  - `completion` siempre se entrega con `DispatchQueue.main.async` (también `BUSY` y `UNREADABLE`), una sola vez; el estado se limpia ANTES de llamarla, así que desde `completion` se puede volver a llamar `compose`.
- `TemploVideoComposerTests`: 8 casos (armado completo con pistas, avc1/mp4a, cajas ftyp/moov/mdat sin moof y magenta en el centro y no en la esquina; recorte a 1,5 s; sin audio; archivo ilegible; cancelar; tiempo máximo de 1 ms; `BUSY`; cancel desde `DispatchQueue.global()` y un segundo cancel tardío). El caso 1 pasa la fuente como `file://` y el caso 3 como ruta suelta.
- `templo-video-ios-source.test.ts`: 14 tests (un solo `@objc(` y solo el del plugin, sin `AVVideoCompositionCoreAnimationTool`/`base64`/`async`/`await` como palabra clave, sin `try!`/`fatalError`/`as!`/`!` de desenvolver, capturas `[weak self`, cancel() salta con `runOnMain`, códigos de `ComposerError` dentro de `VIDEO_ERROR_CODES`, nombres de archivo, `file://`, XCTest con `Bundle.module` y 8 casos, fixtures idénticos a Android byte a byte).

## Commits

- `16828d301` test(229-05): candado de fuente del plugin iOS
- `602bc0793` feat(229-05): TemploVideoComposer y TemploVideoFiles para iOS (incluye las dos muestras copiadas con `cp`)
- `36a23368c` test(229-05): XCTest del armado con los 8 casos de Android

## Verificación

- `templo-video-ios-source` + `templo-video-package`: 26 tests en verde (14 + 12). Rojo previo comprobado por falta de fuentes (11 fallos).
- Suite entera de la app: 315 archivos, 7355 tests, todo en verde (7341 + 14), sin ningún rojo.
- `check.sh app`: `app total 12 nuevos 0`. eslint del test: limpio.
- Mutación del test de fuente: agregar al compositor `AVVideoCompositionCoreAnimationTool` (en comentario), `try!`, `z!.w`, `await` y un `@objc(Otro)` hace fallar el test en cada caso (5 de 5); restaurado.
- `grep -c "try!\|fatalError"` sobre las fuentes: 0 y 0. `grep -c "func test"` del XCTest: 8.
- Fixtures: `cmp` byte a byte contra los de Android, idénticos.

## Qué se pudo chequear del Swift y qué no

- No hay `swift` ni `swiftc` ni `clang` en la máquina: NO se compiló ni se chequeó la sintaxis con una herramienta de Swift.
- Chequeo propio: un script de Python (en el scratchpad, fuera del repo) verificó que llaves, paréntesis y corchetes están balanceados en los tres `.swift` (ignorando cadenas y comentarios). Eso es todo lo que se comprobó del Swift; tipos, firmas y semántica quedan para el workflow del plan 07.
- NO se corrió el XCTest ni nada nativo.

## APIs sin confirmar (escritas de memoria, sin compilador)

- `AVMutableVideoComposition(asset:applyingCIFiltersWithHandler:)` como inicializador de conveniencia (en Xcode nuevos está marcado como viejo: debería dar aviso, no error). Confianza alta.
- `AVAsynchronousCIImageFilteringRequest.sourceImage` y `finish(with:context:)` con `context: nil`. Confianza alta.
- `AVAssetExportSession(asset:presetName:)` como inicializador que puede devolver nil; `exportAsynchronously(completionHandler:)`, `status`, `progress`, `cancelExport()`, `timeRange`, `shouldOptimizeForNetworkUse`, `outputFileType = .mp4`. En iOS 18 varios figuran como viejos (avisos). Confianza alta.
- `asset.tracks(withMediaType:)` y `asset.duration` síncronos (viejos desde iOS 16, avisos; son lo único disponible en iOS 15 sin `async`). Confianza alta.
- `AVVideoColorPrimaries_ITU_R_709_2`, `AVVideoTransferFunction_ITU_R_709_2`, `AVVideoYCbCrMatrix_ITU_R_709_2` asignables a `colorPrimaries`, `colorTransferFunction`, `colorYCbCrMatrix` como `String?`. Confianza media-alta (si el compilador pide otro tipo, es un arreglo de una línea).
- `CIImage(contentsOf:)` (optional init), `transformed(by:)`, `cropped(to:)`, `composited(over:)`: todos desde iOS 11/12. Confianza alta.
- `CMTimeMinimum`, `CMTime.zero`, `CMTimeRange(start:duration:)`, `CMTimeValue(Int)`. Confianza alta.
- Test: `Bundle.module` con `subdirectory: "Fixtures"` (recurso `.copy("Fixtures")`; hay respaldo sin subcarpeta), `UIGraphicsImageRendererFormat.default()`, `pngData(actions:)`, `AVAssetImageGenerator.copyCGImage(at:actualTime:)` (viejo desde iOS 18, aviso), `track.formatDescriptions as? [CMFormatDescription]` (el cast de un arreglo de `Any` a un tipo de Core Foundation: si el compilador lo rechaza, usar `as!`, solo en el test), `CGContext(data:…bitmapInfo:)` con 1 pixel. Confianza media-alta.
- Todo está en iOS 15 o antes; nada de iOS 16+ sin `#available`.

## Supuestos a confirmar en el workflow (plan 07)

- Que `AVAssetExportPreset1920x1080` entregue 1080×1920 en vertical cuando la composición fija `renderSize = 1080×1920` (alternativa: `AVAssetExportPresetHighestQuality`, que pesa más). Si el preset impusiera 1920×1080, el test fallará en las medidas.
- Que `request.sourceImage` ya venga derecha para videos grabados en vertical (con `preferredTransform` de rotación). La muestra horizontal del test no ejercita rotación; un video de iPhone en vertical solo se verá en un teléfono.
- Que `cancelExport()` llame siempre al bloque de `exportAsynchronously` (el resultado de cancelar y de tiempo máximo depende de eso; el reloj de tiempo máximo no tiene un segundo seguro).
- Que el muestra de 640×360 (con 1920×1080 como preset) se acepte: si `AVAssetExportSession(asset:presetName:)` devolviera nil, el compositor prueba con `AVAssetExportPresetHighestQuality` (ver desvíos).

## Desvíos

- **Respaldo de preset (Rule 2):** `makeSession` prueba con `AVAssetExportPresetHighestQuality` si el preset pedido no es compatible con el video (devuelve nil), antes de contarlo como fallo del intento. No está en el plan; evita un `ENCODER` falso con videos chicos.
- **Medidas del handler:** se usa el `extent` de `request.sourceImage` y no `naturalSize.applying(preferredTransform)` de la pista para calcular el recorte, porque es lo que el filtro recibe de verdad. El plan decía leer la pista; la lectura de la pista se hace solo para el resultado (sobre el archivo de salida).
- **Entrega asíncrona del resultado:** `completion` nunca se llama dentro de `compose` (ni siquiera `BUSY` o `UNREADABLE`): siempre en la siguiente vuelta del principal. El plan decía solo «hilo principal»; así es consistente y no hay reentradas.
- **Ayudas extra en `TemploVideoFiles`** (`fileURL(from:)`, `uriString(_:)`) para la regla de rutas con o sin `file://`; el plan 06 las usa.
- **Un commit más** que las tres tareas porque el candado de fuente va primero (TDD) y las muestras viajan con el compositor.
- El hook de lint-staged dijo «No staged files match any configured task» en los commits de Swift (esperado: no hay tarea para `.swift`). El de la tarea 1 sí corrió prettier/eslint.

## Para el plan siguiente

- El plugin (plan 06) debe: convertir `source` y `stickerPath` con `TemploVideoFiles.fileURL(from:)`, devolver `uri`/`posterPath` con `TemploVideoFiles.uriString(_:)`, acotar `maxDurationMs` y `timeoutMs`, llamar `cancel()` desde el método del plugin (cualquier hilo está bien) y mapear `ComposerError.rawValue` directo a `call.reject(mensaje, código)` (los seis códigos ya están en `VIDEO_ERROR_CODES`).
- `TemploVideoComposer`, `Composed` y `ComposerError` son internos (sin `public`); el XCTest los ve con `@testable import TemploVideoPlugin`. El único `@objc(` del paquete debe ser el del plugin (el test de fuente lo exige y revisa también los archivos del plan 06 si están en `Sources/`).
- `progress` llega cada 0,25 s en el principal con un entero 0 a 100; el plugin lo reenvía como `notifyListeners("progress", data: ["percent": …])`.
- El XCTest lo corre el workflow del plan 07 (`xcodebuild test`, esquema `TemploVideo`, inferido).

## Known Stubs

Ninguno.

## Self-Check: PASSED
