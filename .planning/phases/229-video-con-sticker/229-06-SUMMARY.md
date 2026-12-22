---
phase: 229-video-con-sticker
plan: 06
subsystem: app/native-plugin-ios
tags: [capacitor-plugin, phpicker, uiimagepickercontroller, info-plist]
requires: [229-05]
provides:
  [
    TemploVideoPlugin.swift,
    TemploVideoProbe.swift,
    textos de permisos de iPhone,
  ]
affects: [229-07]
key-files:
  created:
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoPlugin.swift
    - el-templo-app/src-capacitor/plugins/templo-video/ios/Sources/TemploVideoPlugin/TemploVideoProbe.swift
  modified:
    - el-templo-app/test/templo-video-ios-source.test.ts
    - el-templo-app/test/ios-info-plist.test.ts
    - el-templo-app/src-capacitor/ios/App/App/Info.plist
requirements: [VS-01, VS-04, VS-05, VS-08]
---

# Phase 229 Plan 06: Plugin TemploVideo de iOS Summary

Plugin `TemploVideo` de iPhone: galería con `PHPickerViewController` (sin permiso), grabación con `UIImagePickerController` (tope de 30 s), armado con el compositor del plan 05, avance, cancelar y limpiar; más los textos de cámara y micrófono que nombran los videos para compartir. Todo el Swift quedó SIN compilar.

## Hecho

- `TemploVideoPlugin.swift`: único `@objc(TemploVideoPlugin)`, `CAPPlugin + CAPBridgedPlugin` con el mismo molde que `@capacitor/share` (`identifier`, `jsName = "TemploVideo"`, `pluginMethods` con los seis métodos, `@objc func x(_ call: CAPPluginCall)`). Delegados en `extension` del mismo archivo.
  - `isAvailable`: `available: true`, `canRecord` según `isSourceTypeAvailable(.camera)`.
  - `pickVideo` / `recordVideo`: presentan en `DispatchQueue.main` desde `bridge?.viewController`; guardan la llamada en `pendingCall` (y `bridge?.saveCall`); si ya hay `pendingCall` o una pantalla presentada, `BUSY`.
  - `recordVideo`: sin cámara o sin tipo `movie` disponible, `NO_CAMERA` (así responde el simulador); permiso `.denied`/`.restricted`, `PERMISSION`; `maxSeconds` acotado a 1 a 30 (30 si falta).
  - Cancelar el selector (sin resultados) o la cámara, `CANCELED`. Cualquier archivo que no se puede leer o copiar, `UNREADABLE`.
  - Galería: la copia a `elegido.<ext>` ocurre DENTRO del bloque de `loadFileRepresentation`; después `info` + `writePoster` y resolve (`source` y `posterPath` con `absoluteString`, `file://`). Cámara: mueve (o copia si mover falla) `info[.mediaURL]` a la misma carpeta, en un hilo de fondo.
  - `compose`: `source` y `stickerPath` por `TemploVideoFiles.fileURL(from:)`; `maxDurationMs` 1000 a 30000 (def. 30000) y `timeoutMs` 1000 a 300000 (def. 120000), iguales a Android; `progress` por `notifyListeners("progress", data: ["percent": n])`; `uri` con `absoluteString` (`file://`); error con `call.reject(mensaje, error.rawValue)`. `isIdleTimerDisabled = true` mientras arma y `false` al terminar (en `BUSY` no se apaga: el otro armado sigue).
  - `cancel` y `clearCache` resuelven siempre. Todo `resolve`/`reject` que sigue a un delegado pasa por `settle`, que salta a `DispatchQueue.main`, limpia `pendingCall` y libera la llamada.
- `TemploVideoProbe.swift`: `info(url:)` (duración, medidas ya giradas con `preferredTransform`) y `writePoster(from:to:maxSide:)` (`AVAssetImageGenerator`, `appliesPreferredTrackTransform`, `maximumSize` 1920, cuadro en `min(1 s, duración / 2)`, JPEG 0,85).
- `Info.plist`: cámara con la oración nueva al final; micrófono con el texto del plan.
- Tests: `templo-video-ios-source.test.ts` pasó de 14 a 25 (un solo `@objc(`, `jsName`, los seis nombres de `pluginMethods`, los códigos literales de `reject(`/`fail(` en `VIDEO_ERROR_CODES` y cubren CANCELED/NO_CAMERA/PERMISSION/UNREADABLE/BUSY, `file://`, sin `base64`/`CoreAnimationTool`/`requestAuthorization`, copia dentro del bloque, hilo principal). `ios-info-plist.test.ts`: un `it` nuevo (cámara y micrófono contienen «compart» y «Conquer»).

## Commits

- `bbb8f1835` feat(229-06): plugin TemploVideo para iOS
- `a263ae61c` feat(229-06): textos de cámara y micrófono nombran los videos para compartir

## Verificación

- `templo-video-ios-source.test.ts`: 25 de 25 en verde; `grep @objc(` sobre `ios/Sources`: una sola línea, `@objc(TemploVideoPlugin)`.
- `ios-info-plist.test.ts`: 6 de 6 (rojo previo del `it` nuevo comprobado antes de tocar el plist); XML balanceado (24 `<string>`).
- Suite entera de la app: 315 archivos, 7367 tests, todo en verde, sin ningún rojo (antes 7355; +11 +1).
- `check.sh app`: `app total 12 nuevos 0`. eslint de los dos tests: limpio.
- La reglas anteriores del test de fuente (sin `!` de desenvolver, sin `try!`, sin `async`/`await` como palabra clave) también pasan sobre los dos archivos nuevos.

## Qué se pudo chequear del Swift y qué no

NO hay compilador de Swift: nada se compiló. Solo se cotejó contra el código Swift/Objective-C de Capacitor 8 y `@capacitor/camera` instalados (`CAPPluginCall.swift`, `CAPPlugin.h`, `CAPBridgeProtocol.swift`, `JSTypes.swift`, `SharePlugin.swift`, `CameraPlugin.swift`) y los tests de fuente.

## APIs CONFIRMADAS contra una fuente en disco

`CAPPlugin`/`CAPBridgedPlugin` con `identifier`, `jsName`, `pluginMethods`; `CAPPluginMethod(name:returnType:)`; `call.reject(_ message:, _ code:, ...)`; `call.resolve(_:)`; `call.getString(_:)`, `call.getInt(_:_:)`; `notifyListeners(_:data:)`; `bridge?.viewController`, `bridge?.saveCall(_:)`, `bridge?.releaseCall(_:)`; `UIImagePickerController` con `delegate` y `present`; `PHPickerViewController(configuration:)` + `delegate` + `PHPickerViewControllerDelegate.picker(_:didFinishPicking:)`; `imagePickerControllerDidCancel`, `didFinishPickingMediaWithInfo`, `AVCaptureDevice.authorizationStatus(for: .video)` (en `CameraPlugin.swift`).

## APIs SIN confirmar contra una fuente en disco (de memoria)

- `PHPickerConfiguration.preferredAssetRepresentationMode = .current` (iOS 14+) y `.filter = .videos`, `selectionLimit` (la cámara de Capacitor usa `PHPickerConfiguration(photoLibrary:)` y `.images`; yo uso el `init()` sin biblioteca). Confianza alta.
- `NSItemProvider.loadFileRepresentation(forTypeIdentifier:completionHandler:)` con cierre `(URL?, Error?)` y `hasItemConformingToTypeIdentifier(_:)`. Confianza alta.
- `UTType.movie.identifier` con `import UniformTypeIdentifiers` (iOS 14+). Confianza alta.
- `UIImagePickerController.availableMediaTypes(for:)` (devuelve `[String]?`), `.cameraCaptureMode = .video`, `.videoQuality = .typeHigh`, `.videoMaximumDuration`, `InfoKey.mediaURL`. Confianza alta.
- `AVAsset.tracks(withMediaType:)`, `asset.duration` (viejos en iOS 16+, solo avisos), `AVURLAsset(url:)`, `track.naturalSize` + `preferredTransform`. `AVAssetImageGenerator.copyCGImage(at:actualTime:)` (viejo en iOS 18, aviso), `maximumSize`, `appliesPreferredTrackTransform`. `UIImage.jpegData(compressionQuality:)`. Confianza alta.
- `CAPPluginCall.getInt(_:_:)` con un número JavaScript fraccionario o flotante: devolvería el valor por defecto; no se probó. `maxSeconds` llega entero desde la app.

## Supuestos (la opción recomendada por el plan, a mirar en el workflow o en teléfono)

- `isModalInPresentation` no se toca: un deslizamiento hacia abajo del selector llama igual al delegado con lista vacía (`CANCELED`). En la cámara de pantalla completa no hay deslizamiento.
- Micrófono negado: no se bloquea; iOS graba sin sonido (el plan solo pide controlar cámara).
- `isAvailable` resuelve en el principal por tocar `UIImagePickerController`.
- Mensajes de error en español rioplatense cortos y sin signos de exclamación (el test de fuente prohíbe un `!` pegado a un identificador).
- `settle` ignora un resultado que llegue sin `pendingCall` (p. ej. un delegado que se dispara dos veces): no resuelve dos veces.

## Desvíos

- **Pre-commit reformateó 3 líneas viejas de `ios-info-plist.test.ts`** (el `it.each(...)` de la línea 43): lint-staged corre prettier también sobre ese archivo y volvió a partir la llamada aunque la había restaurado a mano. Es solo formato, no cambia ningún test existente; el diff de ese archivo tiene esas líneas más el `it` nuevo.
- El RED del test de fuente (tarea 1) no se vio antes del código: se escribió el plugin y el test juntos. Compensación: el candado de fuente del plan 05 ya cubría las reglas duras y pasa sobre los archivos nuevos.
- En la tarea 2 el texto de cámara pasó de terminar sin punto a «…tu coach. También para grabar los videos que compartís desde la app.» (se agregó el punto para unir las dos oraciones).

## Lo que quedó sin compilar (para el workflow del plan 07)

- `TemploVideoPlugin.swift` y `TemploVideoProbe.swift` enteros (sintaxis, tipos, `public` en los métodos de los delegados, acceso `private` de `settle`/`fail`/`ingest` desde las `extension` del mismo archivo, que Swift permite).
- Que `cap sync` anote el plugin (un solo `@objc(`) y que el esquema `TemploVideo` compile con los cuatro archivos Swift.
- Todo lo de pantallas (galería, cámara, permiso negado, simulador sin cámara) solo se ve en un iPhone; el workflow no las toca.

## Para el plan siguiente

- El workflow del plan 07 compila el paquete completo (`xcodebuild`): mirar primero errores de `TemploVideoPlugin.swift`/`TemploVideoProbe.swift` (no se compiló nunca). El `posterPath` y `source` ahora salen siempre `file://`; la app ya los acepta (contrato del plan 01).

## Known Stubs

Ninguno.

## Self-Check: PASSED
