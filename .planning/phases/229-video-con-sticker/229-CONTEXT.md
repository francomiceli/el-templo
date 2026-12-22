# Fase 229: Video con el sticker encima — Contexto

**Armado:** 2026-12-21 · **Estado:** listo para ejecutar (cadena secuencial, un plan por ola)
**Worktree:** `/home/franco/projects/et-compartir-video`, rama `feat/compartir-video` (base `origin/master` `95791ea0e` + 3 commits propios). SIN PUSH.

<domain>

## Qué entrega la fase

En la pantalla de compartir de la app del alumno (`el-templo-app/src/pages/SharePage.vue`), además de foto propia o fondo, el alumno puede elegir un VIDEO de su galería o GRABARLO desde la app. La app le pega encima el mismo bloque de datos que hoy va sobre la foto (logo, título, sesiones, ejercicios, código) y saca un MP4 terminado que sale por el menú del sistema.

Franco no puede probar en teléfonos. Prioridad absoluta: que no se rompa nada de lo que hoy anda y que cualquier fallo termine en un aviso, nunca en un cierre ni en volver a la home.

## Requisitos de la fase (ids para los planes)

- **VS-01** Elegir un video de la galería o grabarlo desde la app (Android e iPhone), sin que el video pase por JavaScript.
- **VS-02** Armar el MP4 con el sticker encima: vertical, hasta 30 s, con sonido, H.264 + AAC.
- **VS-03** Compartirlo por el menú del sistema; el registro manda `media: 'video'`; el Aura no cambia.
- **VS-04** A prueba de fallos: todo error termina en un aviso y el alumno sigue con foto o fondo; en web no aparece.
- **VS-05** Caché limpia: se borra al salir de Compartir y al arrancar.
- **VS-06** Recuperación tras el reinicio de Android también para el video, solo en Compartir.
- **VS-07** Verificación sin teléfonos: tests locales + un workflow que arma un video de verdad en emulador y simulador.
- **VS-08** Textos de permisos de iPhone que nombran los videos para compartir.

</domain>

<decisions>

## Decisiones tomadas (no se reabren)

- **D-01 (Franco):** la app arma el video terminado; el alumno lo elige de la galería o lo graba desde la app.
- **D-02 (Franco):** en Android se suma la librería oficial de Google Media3 (Transformer + effect). **Versión fija: 1.11.2** (ver «Verificado»).
- **D-03:** pieza nativa PROPIA y chica, plugin local de Capacitor `TemploVideo`; no las funciones de video de `@capacitor/camera`.
  - Android: galería con el Photo Picker (sin permisos) y grabación con `ACTION_VIDEO_CAPTURE` + `EXTRA_DURATION_LIMIT` + salida a un archivo propio de la caché por el FileProvider que ya existe. AMBOS con `startActivityForResult(call, intent, "callback")` del plugin. `<queries>` para `VIDEO_CAPTURE`. `CAMERA` ya está declarado: se pide antes de grabar. Sin `RECORD_AUDIO`.
  - iOS: `PHPickerViewController` (sin permiso) y `UIImagePickerController` con `videoMaximumDuration`; armado con AVFoundation y `AVMutableVideoComposition(asset:applyingCIFiltersWithHandler:)`; nunca `AVVideoCompositionCoreAnimationTool`; salida H.264 + AAC en `.mp4`.
  - El video NUNCA pasa por JavaScript ni por el puente como datos: solo rutas. El sticker sí viaja: PNG transparente que arma el canvas existente (el diseño «con foto» sin la foto), escrito a la caché con `@capacitor/filesystem`.
- **D-04 (por defecto, a confirmar en el UAT):** piezas con video = semana, mes e invitación (hazañas y año no). Hasta 30 s (si es más largo, se usa el principio). Con sonido. Salida vertical 1080×1920 con recorte «cover»; respaldo a 720×1280 si el codificador falla. Vista previa = un cuadro del video con el sticker encima. El video se arma al tocar «Compartir», con pantalla de espera, avance y «Cancelar». Aura y registro no cambian; el evento `shared` manda `media: 'video'` (ya soportado, commit `a724e2c69`).
- **D-05:** a prueba de fallos. Sin soporte, permiso negado, sin cámara, video ilegible, codificador que falla, tiempo excedido, proceso reiniciado sin resultado → aviso claro y el alumno sigue con foto o fondo. En web la opción no aparece. Tiempo máximo de armado con corte. Se borra de la caché el video, el sticker y el resultado al salir de la pantalla y al arrancar.
- **D-06:** recuperación tras reinicio de Android también para el video (se extiende `share-resume`), solo en Compartir.
- **D-07:** `NSCameraUsageDescription` y `NSMicrophoneUsageDescription` nombran también los videos para compartir; `el-templo-app/test/ios-info-plist.test.ts` sigue en verde.
- **D-08:** verificación sin teléfonos: tests locales (lógica, fuente, manifest, plist) y un workflow aparte que ARMA un video de muestra en emulador de Android (Media3) y en simulador de iPhone (AVFoundation).
- **D-09:** sin bump de versión, sin CDN, sin dependencias de npm de la red. El plugin es un paquete LOCAL dentro del repo.

## Decisiones de diseño de esta planificación (Claude)

- **P-01 Cómo se engancha el plugin: paquete local `templo-video` en `el-templo-app/src-capacitor/plugins/templo-video/`, declarado en `src-capacitor/package.json` como `"templo-video": "link:./plugins/templo-video"`.** `cap sync` (que corre en los builds de tiendas) lo descubre solo y escribe el módulo de Gradle, la lista de plugins de Android, el `Podfile` y la lista de clases de iOS. Frente a registrarlo a mano: en Android sería una línea en `MainActivity`, pero en iOS obligaría a editar `project.pbxproj` a mano (4 entradas por archivo Swift, más un `ViewController` propio y el storyboard, más un target de tests) sin poder compilar acá. Con el paquete, `project.pbxproj` no se toca. Costo: 3 líneas del lockfile de `src-capacitor` escritas a mano (`link:` no agrega paquetes al lockfile, solo la entrada del importador).
- **P-02 Android en Java, no Kotlin:** el módulo no necesita el plugin de Kotlin de Gradle (un riesgo menos de versiones).
- **P-03 El permiso de cámara se pide desde la app** con el `ensureCameraPermission` que ya existe; el plugin solo comprueba y rechaza con `PERMISSION`.
- **P-04 Android no copia el video elegido:** guarda la dirección que da el Photo Picker (`content://…`) y Media3 la lee directo. iOS sí copia (el sistema entrega una copia temporal).
- **P-05 La vista previa reusa el camino de la foto:** el plugin deja un cuadro JPEG en la caché; la app lo lee y se lo pasa a `composePieceCard` como si fuera la foto.
- **P-06 El aviso de fallo del armado tras un reinicio:** antes de armar se anota un punto de retorno `video-export`; si Android mata la app en el medio, al reabrir vuelve a Compartir con el aviso «No pudimos armar tu video».

## Nombres y números fijos (contrato; todos los planes los usan tal cual)

Plugin `TemploVideo` (JS: `registerPlugin('TemploVideo')`):

| Método                                                       | Entrada         | Devuelve                                     |
| ------------------------------------------------------------ | --------------- | -------------------------------------------- |
| `isAvailable()`                                              | —               | `{ available: boolean, canRecord: boolean }` |
| `pickVideo()`                                                | —               | `PickedVideo`                                |
| `recordVideo({ maxSeconds })`                                | número          | `PickedVideo`                                |
| `compose({ source, stickerPath, maxDurationMs, timeoutMs })` | rutas y números | `ComposedVideo`                              |
| `cancel()`                                                   | —               | nada (no rechaza)                            |
| `clearCache()`                                               | —               | nada (no rechaza)                            |
| evento `progress`                                            | —               | `{ percent: number }` (0 a 100)              |

- `PickedVideo = { source: string, posterPath: string, durationMs: number, width: number, height: number }`. `source` es opaco para la app (Android: `content://` o `file://`; iOS: ruta de archivo).
- `ComposedVideo = { uri: string, durationMs: number, width: number, height: number, sizeBytes: number }` (`uri` es `file://…`).
- Códigos de rechazo (`call.reject(mensaje, código)`): `CANCELED`, `PERMISSION`, `NO_CAMERA`, `UNREADABLE`, `UNAVAILABLE`, `BUSY`, `TIMEOUT`, `ENCODER`, `FAILED`.
- Carpeta nativa: `<caché>/share-video/` con `captura.mp4` (grabado), `elegido.<ext>` (solo iOS), `cuadro.jpg`, `salida.mp4`. Sticker: `share/sticker.png` en `Directory.Cache`.
- Números: 30 s (`VIDEO_MAX_MS = 30000`), tope de armado 120 s (`VIDEO_COMPOSE_TIMEOUT_MS = 120000`), salida 1080×1920 a 5 Mbps, respaldo 720×1280 a 3 Mbps, 30 cuadros por segundo como máximo, cuadro de vista previa con lado mayor de 1920 px.
- Android: `@CapacitorPlugin(name = "TemploVideo")`, paquete Java `com.eltemplo.video`, callbacks `onPickResult` y `onRecordResult`. En el evento `appRestoredResult` llegan `pluginId: 'TemploVideo'` y `methodName: 'pickVideo' | 'recordVideo'`.

## Supuestos sin confirmar por Franco (numerados)

1. **S-01** Piezas con video: semana, mes e invitación (D-04).
2. **S-02** Tope de 30 s y, si el video es más largo, se usa el principio sin dejar elegir el tramo.
3. **S-03** Se conserva el sonido del video (sin opción de silenciar).
4. **S-04** Calidad: 1080×1920 a 5 Mbps (un video de 30 s pesa unos 19 MB); respaldo 720×1280 a 3 Mbps (unos 11 MB).
5. **S-05** Tope de espera del armado: 2 minutos; después se corta con aviso.
6. **S-06** El texto del mensaje y el código viajan igual que con la foto (WhatsApp los muestra como pie del video; Instagram los ignora, igual que hoy).
7. **S-07** Subir la rama `feat/compartir-video` a GitHub para correr el workflow de prueba (no despliega nada: no es `staging` ni `master`). Necesita el OK de Franco para el push y que Franco cuente el resultado.
8. **S-08** El workflow nuevo usa la acción de terceros `reactivecircus/android-emulator-runner@v2` (la estándar para emuladores en GitHub).
9. **S-09** Textos nuevos (botones, avisos, espera) en borrador: los lee Franco en el UAT.
10. **S-10** No se compila Android en local. Se podría (hay SDK 36 y Java 21), pero Gradle bajaría Media3 a la caché de la máquina: queda apagado salvo que Franco diga que sí.
11. **S-11** Foto y video son excluyentes: elegir uno saca el otro.

</decisions>

<verified>

## Verificado el 2026-12-21 (no volver a investigar)

- **Media3 1.11.2** es la última estable (lista de versiones de Google Maven: 1.11.2 estable, 1.12.0 todavía `rc`). Bajé los `.aar` de `media3-transformer` y `media3-effect` 1.11.2 y leí sus metadatos: `minCompileSdk=36` (el proyecto compila con 36), `minSdkVersion=23` (el proyecto tiene 24), `minAndroidGradlePluginVersion=1.0.0` (el proyecto usa 8.13.0), `kotlin-stdlib 2.2.10` (el plugin de cámara ya trae Kotlin 2.2.20).
- **Firmas de Media3 1.11.2 confirmadas con `javap`:** `new Transformer.Builder(Context)` con `setVideoMimeType(String)`, `setAudioMimeType(String)`, `setEncoderFactory(Codec.EncoderFactory)`, `addListener(Transformer.Listener)`, `build()`; `Transformer.start(Composition, String)`, `start(EditedMediaItem, String)`, `getProgress(ProgressHolder)` (campo `progress`), `cancel()`; `Transformer.Listener.onCompleted(Composition, ExportResult)` y `onError(Composition, ExportResult, ExportException)`; `new EditedMediaItem.Builder(MediaItem)` con `setEffects(Effects)`; `new Effects(List<AudioProcessor>, List<Effect>)`; `EditedMediaItemSequence.withAudioAndVideoFrom(List<EditedMediaItem>)`; `new Composition.Builder(EditedMediaItemSequence, EditedMediaItemSequence...)` con `setHdrMode(int)` y `Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL`; `new OverlayEffect(List<TextureOverlay>)`; `BitmapOverlay.createStaticBitmapOverlay(Bitmap)`; `Presentation.createForWidthAndHeight(int, int, int)` con `Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP`; `FrameDropEffect.createDefaultFrameDropEffect(float)`; `new DefaultEncoderFactory.Builder(Context)` con `setEnableFallback(boolean)` y `setRequestedVideoEncoderSettings(VideoEncoderSettings)`; `new VideoEncoderSettings.Builder().setBitrate(int)`; `ExportResult` con `durationMs`, `fileSizeBytes`, `width`, `height`; `ExportException.ERROR_CODE_ENCODER_INIT_FAILED`, `ERROR_CODE_ENCODING_FAILED`, `ERROR_CODE_ENCODING_FORMAT_UNSUPPORTED`, `ERROR_CODE_DECODING_FORMAT_UNSUPPORTED`, `ERROR_CODE_IO_FILE_NOT_FOUND`.
- **El build de tiendas compila contra Capacitor 8.2.0.** Los workflows hacen `pnpm install --frozen-lockfile` dentro de `el-templo-app/src-capacitor` y ahí `npx cap sync`; el `src-capacitor/pnpm-lock.yaml` fija `@capacitor/android`, `@capacitor/core` y `@capacitor/ios` en 8.2.0. El 8.3.4 del `node_modules` de la app solo aporta el JavaScript del bundle. Los `capacitor.settings.gradle` y `Podfile` commiteados apuntan a 8.3.4: son restos de un `cap sync` local y CI los reescribe.
- **El mecanismo del resultado restaurado está en 8.2.0** (leído en `com/getcapacitor/Plugin.java` y `Bridge.java`): `initializeActivityLaunchers()` registra un lanzador por cada método `@ActivityCallback` al cargar el plugin (`PluginHandle` carga en el constructor); `startActivityForResult(call, intent, callbackName)` guarda la llamada (`setPluginCallForLastActivity` + `saveCall`); `Bridge.saveInstanceState` persiste plugin, método y opciones (`Plugin.saveInstanceState()` guarda el JSON de las opciones); `Bridge.restoreInstanceState` rearma la llamada con `CALLBACK_ID_DANGLING` y llama `restoreState`; `triggerActivityCallback` usa esa llamada si no hay otra; `AppPlugin` emite `appRestoredResult` reteniéndolo hasta que alguien escucha.
- **Cómo descubre `cap sync` un plugin** (CLI 8.2.0, `dist/plugin.js`, `android/update.js`, `util/iosplugin.js`): recorre las dependencias de `src-capacitor/package.json`, toma las que tienen la clave `capacitor` en su `package.json`; en Android busca `@CapacitorPlugin … class X` al comienzo de línea; en iOS anota el primer `@objc(Nombre)` de cada archivo Swift y usa el nombre del `.podspec` para el `Podfile`.
- **Android hoy:** `minifyEnabled = true` en release (R8); las reglas de Capacitor conservan toda clase que extiende `Plugin`. `file_paths.xml` ya expone toda la caché (`<cache-path path="." />`). Manifest: `CAMERA` declarado, sin `<queries>`, `largeHeap` en true. `MainActivity` vacío.
- **iOS hoy:** CocoaPods, iOS 15.0, runner `macos-26`. Las cuatro claves de permisos existen; cámara y micrófono nombran solo Conquer.
- **CI (`ci.yml`) no compila nada nativo:** solo corre lint, vitest y build web de la app. El lint barre `./src*/**/*.{js,ts,…}`, o sea también `src-capacitor/`: el paquete del plugin no lleva ningún `.js` ni `.ts`.
- **En esta máquina:** `ffmpeg`, `ffprobe`, Java 17 y 21, SDK de Android (plataformas 34 a 36). No hay Xcode ni `gh`.
- **Bases de tipos del worktree:** api 5, app 12, admin 54.

## Inferido (lo confirma el workflow de prueba o la build de tiendas)

- Que `pnpm install --frozen-lockfile` acepte la entrada `link:` escrita a mano en el lockfile.
- Que `xcodebuild test` encuentre el esquema del paquete Swift con el nombre `TemploVideo`.
- Que el codificador del emulador soporte 1080×1920 (si no, el test ejercita el respaldo a 720×1280 y lo dice).
- Que `@capacitor/share` comparta `file://…/cache/share-video/salida.mp4` igual que hoy comparte `share/el-templo.jpg`.
- Que R8 no rompa Media3 en release (trae sus propias reglas): el workflow arma la app en release sin firmar para verlo.

</verified>

<risks>

## Riesgos que hay que decir sin suavizar

1. **Todo el código nativo se escribe a ciegas.** Acá no se puede compilar iOS, y Android no se compila por regla. La primera compilación real es el workflow, que necesita un push con OK de Franco, y el resultado vuelve por Franco. Hay que contar con una a tres vueltas de arreglo (planes `229-07b`, `229-07c`…) antes de que el workflow quede verde.
2. **El workflow prueba el armado, no la galería ni la cámara.** Elegir y grabar dependen de pantallas del sistema que un test no puede tocar; quedan cubiertos por tests de fuente y por la lectura del código de Capacitor. Lo mismo la recuperación tras el reinicio: solo se sabrá en un teléfono.
3. **Armar video es lo más pesado que hace la app.** En un Android con poca memoria el sistema puede cerrar la app en medio del armado. Queda cubierto con el punto de retorno `video-export` (vuelve a Compartir con un aviso), pero el alumno va a ver un reinicio.
4. **Cámaras de fabricante:** algunas ignoran el tope de duración o el archivo de salida. El plugin acepta las dos formas de respuesta y el recorte a 30 s se aplica igual al armar.
5. **Peso del APK:** Media3 suma del orden de 2 a 3 MB (inferido; el número real sale del workflow).

</risks>

<canonical_refs>

## Referencias

- Hallazgos previos: `/home/franco/.claude/projects/-home-franco-projects-el-templo/memory/project_compartir_video_con_sticker.md`.
- Compartir hoy: `el-templo-app/src/modules/share/` (`useSharePhoto.ts`, `share-resume.ts`, `send-image.ts`, `share-flow.ts`, `share-api.ts`, `compose-piece-card.ts`, `piece-card-layout.ts`), `src/boot/share-resume.ts`, `src/pages/SharePage.vue`.
- Nativo: `el-templo-app/src-capacitor/` y `.github/workflows/build-android-*.yml`, `build-ios-*.yml`, `ci.yml`.
- Método de ejecución: `.docs/tools/reglas-ejecutor-229.md`, `prompt-ejecutor-229.md`, `post-plan-229.sh`, `check.sh`.

</canonical_refs>

<plans>

## Planes (secuenciales)

| Plan | Qué hace                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------ |
| 01   | Contrato del plugin, números, textos y errores en la app (lógica pura con tests)                       |
| 02   | Paquete local `templo-video`: esqueleto, enganche `link:`, Media3 1.11.2, `<queries>`, tests de fuente |
| 03   | Android: elegir y grabar con resultado que sobrevive al reinicio                                       |
| 04   | Android: armado con Media3 + test instrumentado + videos de muestra                                    |
| 05   | iOS: armado con AVFoundation + XCTest                                                                  |
| 06   | iOS: elegir y grabar + textos de permisos                                                              |
| 07   | Workflow de prueba (emulador y simulador)                                                              |
| 08   | App: sticker transparente, composable del video y envío                                                |
| 09   | App: la pantalla de Compartir con video                                                                |
| 10   | App: recuperación tras el reinicio y limpieza de caché                                                 |
| 11   | Verificación final, UAT y lista de lo que solo dirá la build de tiendas                                |

</plans>
