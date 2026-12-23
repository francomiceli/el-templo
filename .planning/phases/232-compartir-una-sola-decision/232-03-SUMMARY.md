---
phase: 232-compartir-una-sola-decision
plan: 03
subsystem: share
tags: [composables, galeria, sticker, reinicio, deslizar]
requires: ["232-01", "232-02"]
provides:
  [
    useShareMedia,
    usePieceSlides,
    restoredMediaOf,
    offerRestoredMedia,
    claimRestoredMedia,
    keepsCache,
    writeStickerForPhotos,
    PHOTOS_STICKER_PATH,
  ]
key-files:
  created:
    - el-templo-app/src/modules/share/useShareMedia.ts
    - el-templo-app/src/modules/share/usePieceSlides.ts
    - el-templo-app/src/modules/share/__tests__/use-share-media.test.ts
    - el-templo-app/src/modules/share/__tests__/use-piece-slides.test.ts
    - el-templo-app/src/modules/share/__tests__/share-resume-media.test.ts
  modified:
    - el-templo-app/src/modules/share/share-resume.ts
    - el-templo-app/src/boot/share-resume.ts
    - el-templo-app/src/modules/share/video-cache.ts
    - el-templo-app/src/modules/share/video-types.ts
    - el-templo-app/src/modules/share/share-copy.ts
requirements-completed: [D-02, D-05, D-08, D-09]
---

# Fase 232, plan 03: la lógica de la app, sin pantalla

Galería única, guardado del sticker, piezas para deslizar, textos y vuelta tras el reinicio. `SharePage.vue` no se tocó: el plan 04 solo tiene que dibujar.

## Commits

- `35d2538b9` galería única, sticker a las fotos y textos
- `21867fb1b` volver a Compartir con la galería única abierta
- `0ac3f98d1` piezas para deslizar
- docs: este resumen

## Verificación

- `src/modules/share` y `src/boot`: 80 archivos, **2236 tests en verde**.
- Suite entera de la app: **331 archivos, 7919 tests en verde**.
- Tipos: **13 errores**, los de la base.
- Lint de los archivos tocados: limpio.
- `git diff` del plan: sin `SharePage.vue`, `useSharePhoto.ts` ni nada de `el-templo-api`.

### Mutaciones (deshechas con Edit)

| Mutación                              | Caen                                                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keepsCache` sin `media`              | 3: dos de comportamiento del arranque (Android y iPhone, «no limpia la caché») y el de la función pura                                               |
| `usePieceSlides` sin mirar la versión | 4 de comportamiento: armado viejo tras `refresh`, foto anterior que reaparece, armado tardío de la propia ya sacada y falla vieja que marca la nueva |

## Firmas

Los nombres de `<interfaces>` quedaron igual. Lo que se suma:

- Tipos exportados: `PickResult`, `StickerResult`, `ShareMediaTargets`, `ShareMediaDeps`, `UseShareMedia`, `SlideId`, `PieceSlidesDeps`, `UsePieceSlides`.
- `ShareMediaDeps`: `supported()`, `plugin` (`isAvailable`, `pickMedia`, `saveImage`), `readPhoto(path)`, `writeSticker(blob)`.
- `keepsCache(source: ResumeSource): boolean` y `PHOTOS_STICKER_PATH`.

## Para el plan 04

1. **Textos de falla que hablan de «video» (a resolver).** `pick()` avisa con `video.fail(code)`, como pide el plan. Si lo que falla es una foto, `UNREADABLE` dice «No pudimos leer ese video. Probá con otro o seguí con una foto.», y `PERMISSION` y `UNAVAILABLE` hablan de cámara y de armar el video. Conviene un texto neutro antes de publicar; la pantalla sola no puede distinguirlo.
2. Con un video ya puesto, un aviso de `pick()` llega a `videoState.notice`, y la pantalla de hoy lo marca `retry: true` (reintentaría compartir el video anterior). «Elegir otro» tiene que ser la salida.
3. `features` arranca en `false` hasta `ready`: un `legacy` calculado como «nativo y sin `pickMedia`» vale `true` ese instante. `pick()` ya espera solo.
4. `media.lost` se apaga con `pick()` y con `cleanup()`. Si el alumno sigue por la cámara o por el camino viejo, la pantalla tiene que poner `media.lost.value = false`.
5. `setOwn(true)` siempre hace actual la propia, pero no la rearma: al cambiar de foto, `setOwn(true)` y `refresh(['own'])` en el mismo paso (sale un solo armado). Llamarlo solo cuando cambió la foto o el cuadro.
6. `composing` es `true` hasta que la actual esté armada, también antes de `start`. Las promesas de `start` y `refresh` resuelven cuando no queda nada por armar. Si un armado falla, `urlOf` de esa pieza queda en `null`; se reintenta con `refresh([current])`.
7. Un segundo `saveSticker` mientras hay uno en curso recibe la misma promesa: usar `saving` para no mostrar el aviso dos veces.
8. `picking` también está prendido mientras se lee la foto recuperada tras un reinicio.
9. `videoState.cleanup()` ya borra los dos stickers; `media.cleanup()` solo descarta lo que venga en camino.

## Desvíos

1. **[DRY] `boot/share-resume.ts`.** Las escuchas de video, foto y galería única son una sola función (`expectRestored`). El texto del `warn` cambió a «No se pudo escuchar lo que se estaba eligiendo». `restoredVideoOf` y `restoredMediaOf` comparten `isCanceled`.
2. Un commit por tarea (pedido del orquestador): no hay commits `test(...)` separados. Las tareas 1 y 2 se vieron en rojo antes del código; en la tarea 3 los tests y el composable se escribieron juntos, sin corrida en rojo (la mutación 2 muestra que muerden).

## Opciones elegidas ante una duda

- Lo recuperado tras un reinicio que llega con otra galería ya abierta se descarta: gana lo nuevo.
- Segundo toque en `pick()` mientras hay uno en curso: `'none'`, sin aviso.
- Salir de la pantalla mientras se escribe el sticker: no se llama a `saveImage`.
- Si falla un rearmado, la imagen vieja se suelta (como hace hoy la pantalla).
- El log de un armado fallido lleva solo el nombre del error: el texto de `loadImage` trae el comienzo de la foto.

## Tests viejos tocados

- `video-types.test.ts`: la lista de `VIDEO_PIECE_KINDS` y `allowsVideo('achievement')` (los nombra el plan). Se sumó un caso para `PHOTOS_STICKER_PATH`.
- `boot/__tests__/share-resume.test.ts`: el mock suma los nombres nuevos y un bloque `media`; los casos viejos no cambian.
- `share-resume-boot-source.test.ts`: un caso nuevo. El viejo «no limpia cuando hay un video por recuperar» busca `video-camera` y `video-gallery` como texto en el arranque; ahora los encuentra en el comentario de cabecera, porque la lista pasó a `keepsCache`. La cobertura real es la de comportamiento.
- `share-copy.test.ts` y `video-cache.test.ts`: solo casos nuevos.

## Sin comprobar

- Nada de esto se ejecutó en un teléfono ni en un navegador: todo con plugin y dependencias falsas.
- La pantalla de hoy ya ofrece video en las hazañas (D-08) porque usa `allowsVideo`; la foto en hazañas la cierra el plan 04.

## Known Stubs

Ninguno. `useShareMedia`, `usePieceSlides`, `claimRestoredMedia` y los textos nuevos quedan sin usar a propósito hasta el plan 04.

## Self-Check: PASSED

Los cinco archivos creados y los commits `35d2538b9`, `21867fb1b` y `0ac3f98d1` existen.
