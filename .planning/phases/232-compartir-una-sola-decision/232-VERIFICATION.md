---
phase: 232-compartir-una-sola-decision
verified: 2026-12-22
status: human_needed
base: 590a8f415
---

# Fase 232: verificación

Lo de la app está probado con tests y visto en captura. **Nada nativo se ejecutó**: el código nuevo de iPhone no se compiló, el de Android solo pasó por `javac`, y nada se probó en un teléfono. Las pruebas que faltan están en `232-UAT.md`.

## Cómo leer los estados

- **probado acá**: hay un test automático que pasó hoy. Varios archivos `*-source` leen el texto del código, no ejecutan la pantalla.
- **visto en captura**: la pantalla se dibujó en Chrome de Windows, con un teléfono simulado y datos de mentira, y la captura se abrió y se comparó con el sketch 071.
- **falta la prueba automática nativa**: el test existe y corre recién en GitHub («Prueba nativa del video»), al subir la rama.
- **falta teléfono real**: solo se puede saber con la app instalada.

Las láminas están en `capturas/`.

## Decisiones

| Decisión                      | Evidencia de hoy                                                                                                                                                                                                                                             | Estado                                                                                           | Falta                                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 Entrada                  | `share-media-button-source`, `share-page-source`; láminas 01, 03, 08, 09 (botón, menú de la cámara, arriba de todo en la hazaña)                                                                                                                             | probado acá, visto en captura                                                                    | El rebote y los tres pulsos no se vieron (las capturas van con «reducir movimiento»): falta teléfono real                                                            |
| D-02 Fondos                   | `use-piece-slides`, `piece-rail-source`, `swipe`; láminas 10 (deslizar con toques simulados) y 05 (globo y código oculto)                                                                                                                                    | probado acá, visto en captura                                                                    | Deslizar con el dedo, TalkBack y VoiceOver: falta teléfono real                                                                                                      |
| D-03 Compartir                | `share-page-source`; láminas 01, 03, 11                                                                                                                                                                                                                      | probado acá, visto en captura                                                                    | El menú de compartir del teléfono: falta teléfono real                                                                                                               |
| D-04 Cinta                    | `share-tag-band-source`, `mi-2026-page-source`; láminas 01, 07 (Mi 2026), 08 (320 px)                                                                                                                                                                        | probado acá, visto en captura                                                                    | Copiar en un teléfono                                                                                                                                                |
| D-05 Sticker                  | `compose-piece-cutout`, `templo-video-android-source`, `templo-video-ios-source`, `ios-info-plist`, `use-share-media`, `share-page-source`; láminas 05 (guardado y sin permiso), 06 (sin botón en app vieja y web), 15 (PNG sobre cuadros, con y sin código) | probado acá, visto en captura                                                                    | `PhotoAndGalleryTest` y `TemploVideoPhotosTests`: falta la prueba automática nativa. Guardar en las fotos del teléfono y agregarlo en Instagram: falta teléfono real |
| D-06 Placa                    | `code-band`, `piece-card-layout`, `piece-card-layout-photo`, `year-layout-golden` (sin cambios), `piece-card-layout-achievement-golden`; láminas 13, 14                                                                                                      | probado acá, visto en captura                                                                    | Que la barra de respuesta de una historia no tape el código: falta teléfono real                                                                                     |
| D-07 Degradé                  | `piece-card-layout-photo`; láminas 02 (estado 11, foto muy clara), 13, 16                                                                                                                                                                                    | probado acá, visto en captura                                                                    | Cómo se ve con fotos propias en una pantalla real                                                                                                                    |
| D-08 Hazañas con foto o video | `piece-card-layout-achievement-photo`, `compose-piece-sticker`, `video-types`, `share-page-achievement-source`; láminas 03 (las cuatro clases), 04 (video), 13, 14                                                                                           | probado acá, visto en captura (foto: las cuatro; video: solo sesiones, con un cuadro de mentira) | Armar el video de una hazaña: falta teléfono real                                                                                                                    |
| D-09 Galería única            | `templo-video-*-source`, `use-share-media`, `share-resume-media`, `boot/share-resume`; láminas 06 (app vieja con los dos caminos, falla de la galería)                                                                                                       | probado acá                                                                                      | `PhotoAndGalleryTest` y `TemploVideoPhotosTests`: falta la prueba automática nativa. La galería, las fotos difíciles y el reinicio: falta teléfono real              |

## Criterios de la fase

| #   | Criterio                                                                                | Resultado                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | «Poné tu foto o video» es lo primero que se ve y abre una sola galería                  | El botón: **visto en captura**, cumplido. La galería única: **falta la prueba automática nativa** y **falta teléfono real**                        |
| 2   | La pieza ocupa al menos 47 % a 360×640 y 70 % a 390×844, y no se achica al elegir       | **Cumplido y medido**: 47,3 % y 70,9 %, igual en todos los estados (tabla de abajo)                                                                |
| 3   | Las cuatro hazañas se comparten con foto y con video, con la medalla abajo a la derecha | Foto: **visto en captura**. Video: **probado acá**; armar y compartir el video: **falta teléfono real**                                            |
| 4   | «Sticker» guarda un PNG transparente en las fotos; se esconde en las apps que no pueden | La transparencia y el botón escondido: **visto en captura**. Guardar en las fotos: **falta la prueba automática nativa** y **falta teléfono real** |
| 5   | «Mi 2026» solo cambia el color de la cinta                                              | **Probado acá** y **visto en captura**                                                                                                             |
| 6   | Si el teléfono reinicia la app al elegir, el alumno vuelve a su pieza con lo elegido    | **Probado acá** con plugin falso. **Falta teléfono real**                                                                                          |

## Medidas

Área de la pieza sobre el área de la pantalla. «Alto» es el alto de la pieza sobre el alto de la pantalla.

| Pantalla               | Pieza (px)    | Área       | Alto   | Vecina que asoma | Sketch          |
| ---------------------- | ------------- | ---------- | ------ | ---------------- | --------------- |
| 360×640                | 247,7 × 440,3 | **47,3 %** | 68,8 % | 44,2 px          | 47,1 %          |
| 390×844                | 362,4 × 644,3 | **70,9 %** | 76,3 % | 1,8 px           | 70,7 % (2,2 px) |
| 320×568 (sin objetivo) | 207,2 × 368,3 | 42 %       | 64,8 % | 44,4 px          | 41,7 %          |

- La misma medida en la entrada, el menú, con foto, con video, armando y falla del video; también en sin conexión de por medio, las cuatro hazañas, foto muy clara, foto recargada, globo del código, sticker, web y app vieja.
- Sede sin cuenta de Instagram (sin cinta): 49,4 % y 73,1 %.
- Antes de los arreglos de este plan: 46,7 % a 360×640, 70,3 % a 390×844 y 31,4 % a 320×568.

## Corrida de hoy

| Qué                                                               | Resultado                                                                                                                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Suite entera de la app, en dos mitades en paralelo                | 333 archivos, **7982 tests en verde**, 0 caídas (3703 + 4279)                                                                                                            |
| `vue-tsc`                                                         | **13 errores**, los de la base. Son ajenos o de entorno; los de `send-image.ts` y `video-cache.ts` son porque `@capacitor/filesystem` no está instalado en este worktree |
| `eslint` sobre los 48 `.ts` y `.vue` de la app que cambió la fase | sin errores                                                                                                                                                              |
| Alcance del diff contra `590a8f415`                               | nada en `el-templo-api` ni `el-templo-admin`; sin cambios en `package.json`, lockfiles, versión, `Podfile`, `project.pbxproj` ni `capacitor.*.gradle`                    |
| `year-layout-golden.test.ts.snap`                                 | sin cambios                                                                                                                                                              |

No se corrió `quasar build` de producción: las pantallas se compilaron con el servidor de desarrollo.

## Defectos encontrados con las capturas y arreglados

| Defecto                                                                                   | Commit      |
| ----------------------------------------------------------------------------------------- | ----------- |
| A 360×640 la pieza medía 46,7 %: la cinta angosta tenía 3 px de margen de más por renglón | `bd3392e37` |
| El botón «Armando…» se veía apagado (Quasar atenúa todo lo deshabilitado)                 | `2f4fd1315` |
| «✓ sumado» tapaba el final de «Compartir» a 360 y 320 px                                  | `e655143f3` |
| A 320 px la cuenta se partía en medio de la palabra y la fila medía 115 px                | `0c6c65261` |

A 320 px el sketch tampoco entraba («Sticker» salía cortado), así que no había un diseño aprobado para ese ancho. Hasta 340 px «Sticker» pone el ícono arriba del texto.

## Supuestos

- `ImageDecoder` (Android) informa las medidas ya giradas, y la miniatura de ImageIO (iPhone) no agranda. Lo comprueban los tests nativos, que no corrieron.
- La librería de la cámara de Android no declara el permiso de escritura con otro tope de versión. Si lo hiciera, falla el paso «Build whole app» de la prueba nativa.
- En Android 7 a 9 el plugin de cámara no cambia de comportamiento (leído en su fuente).
- El sticker sin nombre se guarda como `sticker`, con tope de 80 caracteres.
- Las pantallas vistas en Chrome se ven igual en el iPhone (WebKit). No se comprobó.

## Desvíos de los planes

**01.** La ejecución se cortó con la tarea 3 sin guardar y otra sesión la revisó y la guardó. Se sumó un caso de test para unidad corta. Dos ajustes en `piece-card-layout.test.ts` que salen de bajar la franja.

**02.** `useShareVideo.ts` cambió un tipo (no estaba en la lista del plan). El guardado vuelve a encolar lo pendiente si el reloj corta una lectura. `describe` recibe el trabajo y los archivos. La foto en iPhone también se aplana sobre blanco.

**03.** Las escuchas del arranque quedaron en una sola función. Un commit por tarea, sin commits de test separados. La tarea 3 no se vio en rojo.

**04.** Los fallos de la galería van a `useShareMedia.failed` y no a los avisos del video. `ShareNoticeCard` salió de la página. Sin video posible, el botón va a la galería de fotos de siempre. El renglón «y compartimos tu historia» puede partirse. «✦ +2» se mantiene mientras se arma el video.

**05.** La suite corrió en dos mitades en vez de una sola corrida. Cuatro arreglos de código. Se sumó el tamaño 320×568. Para las capturas, el servidor de desarrollo sirvió la demo con Aura de mentira y «Mi 2026» a pantalla completa; el código de la app no cambió por eso.

## Sin compilar

**Android** pasó por `javac` (plan 02, con sustitutos propios de Media3, JUnit y `androidx.test`), pero **no se corrió Gradle, ni la fusión de manifiestos, ni un test instrumentado**:

- `TemploVideoPlugin.java`: `pickMedia`, `saveImage` y sus respuestas, los ayudantes de foto y video, y los cambios en `describe`, `replaceWorkers` y `discardPoster`.
- `PhotoPrep.java`, `GallerySaver.java`, `VideoFiles.photoFile` y `PhotoAndGalleryTest.java`.

**iPhone: todo lo nuevo está sin compilar** (acá no hay Xcode):

- `TemploVideoPlugin.swift`: `pickMedia`, `presentLibrary`, `saveImage`, `loadPhoto` y los cambios en `pickVideo`, `isAvailable` y `picker(_:didFinishPicking:)`.
- `TemploVideoFiles.swift`: los cambios de caché y foto.
- `TemploVideoPhotos.swift` y `TemploVideoPhotosTests.swift`, enteros.

La prueba nativa compila la app entera de Android, pero en iPhone solo el plugin. La app completa de iPhone se compila recién con la build de tiendas.

## Lo que se notó y no se cambió

- En teléfonos altos la pieza vecina asoma menos de 2 px, igual que en el sketch: se descubre por los puntos y «deslizá para cambiar».
- En «Mi 2026» la cinta crema quedó parecida al botón «Compartir» crema que ya tenía.
- Con una foto cargada y un fondo a la vista, «Compartir» vuelve a oscuro y reaparece el botón grande (se comparte lo que se ve).
- «✦ +2» queda visible mientras se arma el video (el sketch lo escondía).
- En «Armando tu video… No cierres la app.» la palabra «app.» queda sola en un renglón.
- La falla del video dice «seguí con una foto» (texto de la fase 229); el sketch dice «elegí una foto».
- Con el código oculto la pieza ofrece 1 sesión de prueba y con código 3. Ya era así.
- A 320 px el botón de la hazaña roza la punta de la medalla, igual que en el sketch.
- En «Mi 2026» hay toques de menos de 48 px (Cerrar 44, puntos 14×28, «Copiar» 85×36, «Compartir con tu código» 44 de alto). Ya era así.
