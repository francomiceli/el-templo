---
phase: 232-compartir-una-sola-decision
plan: 04
subsystem: share
tags: [compartir, pantalla, deslizar, galeria, sticker, accesibilidad]
requires: ["232-01", "232-02", "232-03"]
provides: [PieceRail, ShareMediaButton, ShareNoticeCard, ShareTagBand compact]
key-files:
  created:
    - el-templo-app/src/modules/share/components/PieceRail.vue
    - el-templo-app/src/modules/share/components/ShareMediaButton.vue
    - el-templo-app/src/modules/share/components/ShareNoticeCard.vue
    - el-templo-app/src/modules/share/__tests__/piece-rail-source.test.ts
    - el-templo-app/src/modules/share/__tests__/share-media-button-source.test.ts
  modified:
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/modules/share/components/ShareTagBand.vue
    - el-templo-app/src/modules/share/useShareMedia.ts
    - el-templo-app/src/modules/share/share-copy.ts
key-decisions:
  - "Se comparte y se registra la pieza que se ve, no la foto cargada"
  - "Los fallos de la galería van a useShareMedia.failed, no a los avisos del video"
  - "«Cambiar» vive dentro de ShareMediaButton para que el menú de las apps viejas sea uno solo"
requirements-completed: [D-01, D-02, D-03, D-04, D-05, D-08, D-09]
---

# Fase 232, plan 04: la pantalla de Compartir nueva y la cinta crema

Compartir quedó en una sola decisión: un botón para foto o video sobre la pieza, fondos que se deslizan, «Sticker» junto a la cinta y avisos en una tarjeta que no corre nada de lugar.

**La pantalla todavía no se vio en un navegador ni en un teléfono. Eso es el plan 05.**

## Commits

- `aebdba332` cinta crema y forma angosta (tarea 1)
- `c94e9e181` pieza que se desliza y botón de la foto (tarea 2)
- `3471211fd` fix: los fallos de la galería no salen como avisos del video (pedido del orquestador)
- `877a1a0eb` la pantalla (tarea 3)

## Verificación

- Suite entera de la app: **333 archivos, 7977 tests en verde**.
- Tipos: **13 errores**, los de la base.
- Lint (`SharePage.vue`, `src/modules/share`, `src/boot/share-resume.ts`): limpio.
- Sass de los SFC nuevos compilado aparte (no hay build en este plan).
- Arnés descartable fuera del repo: `SharePage.vue` montada con un renderer en memoria y el teléfono simulado, 17 escenarios en verde. No mide layout ni estilos.

### Mutaciones (deshechas con Edit)

| Mutación                        | Caen                                                           |
| ------------------------------- | -------------------------------------------------------------- |
| `look` según `photoState.photo` | 2 (fuente de la página y de la hazaña) y 1 escenario del arnés |
| «Sticker» sin `v-if`            | 1 («aparece solo si el teléfono puede guardarlo»)              |

No hizo falta sumar tests.

## Los once estados (lectura del código, contrastada con el arnés salvo estilos)

| Estado                  | Qué se ve                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cargando                | «Cerrar» y un spinner. Sin pie                                                                                                                                                     |
| Sin conexión            | «Cerrar» y la tarjeta «No pudimos preparar tu pieza…» con «Reintentar». Sin pie                                                                                                    |
| Web                     | «Poné tu foto» sin cámara, fondos, cinta sin «Sticker», «Compartir» oscuro. El botón abre el selector de archivos                                                                  |
| App vieja sin pickMedia | «Poné tu foto o video» con cámara, sin «Sticker». El botón (y «Cambiar») abre «Elegir una foto» / «Elegir un video»                                                                |
| Sin plugin de video     | «Poné tu foto» con cámara, menú solo con «Sacar una foto»; el botón va derecho a la galería de fotos. Sin «Sticker»                                                                |
| Hazaña                  | El botón arriba de todo, corrido a la derecha; la piedra sin oscurecer; con foto o video, «Cambiar»                                                                                |
| Sin código              | No hay zona tocable ni globo del código                                                                                                                                            |
| Sede sin cuenta         | Sin cinta; «Sticker» queda solo y centrado. En web o app vieja la fila no existe                                                                                                   |
| Armando video           | Tarjeta «Armando tu video… No cierres la app.» con «Cancelar»; el botón grande dice «Armando… N%» con barra; botón de la foto oculto; cinta, «Sticker», código y deslizar apagados |
| Falló el video          | Tarjeta con el motivo, «Reintentar» y «Elegir otro»; «Compartir» sigue habilitado                                                                                                  |
| Movimiento reducido     | Sin rebote, pulsos, latido ni deslizamiento animado; la barra avanza sin transición. Los spinners de Quasar siguen girando                                                         |

## Desvíos

1. **[Orquestador]** `useShareMedia` expone `failed` en lugar de llamar a `video.fail`; texto nuevo `mediaFailed`.
2. **`ShareMediaButton`** tiene una propiedad de más, `change` («Cambiar» dentro del componente), y expone `openOld()` para el toque que llega antes de saber qué puede el teléfono.
3. **`ShareNoticeCard.vue`**: la página quedaba en 1204 líneas; con la tarjeta afuera son 1110.
4. **Sin video en el teléfono o en la pieza**, el botón llama a la galería de fotos de siempre sin pasar por `pickMedia` (podría devolver un video).
5. **Cinta angosta:** el renglón «y compartimos tu historia» puede partirse; el prototipo lo forzaba a uno solo.
6. **TDD:** la tarea 2 y el fix se vieron en rojo antes del código. En la tarea 1 test y código salieron en el mismo paso. En la tarea 3 los tests viejos se corrieron contra el código nuevo (26 caídas, todas esperadas) y recién después se reescribieron.

## Opciones elegidas ante una duda

- Las tarjetas de error no tienen botón de cerrar (el plan no lo pide): se van al deslizar, al compartir o al empezar otra elección.
- «Elegir otro» en un fallo al compartir aparece solo si la pieza que se ve es la propia.
- Si falla el armado de la pieza propia hay «Reintentar» y «Compartir solo el link», sin «Elegir otro»; se sale deslizando.
- Las flechas del teclado se escuchan en la ventana: al abrir, el foco no está en la pieza.
- `«✦ +2»` se mantiene durante el armado (regla de hoy); el prototipo lo escondía.

## Tests viejos tocados

| Archivo                                           | Qué cambió                                                                                                                                                            | Motivo                                                  |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `share-tag-band-source`                           | terracota pasa a crema; los 36 px valen para la forma ancha                                                                                                           | D-04                                                    |
| `share-page-source`                               | chips del relieve, relieve al compositor, `watch` triple, URL de objeto y «descarta lo tardío» (`myTurn`), UAT 15 y «solo el link» (`composeFailed`), cuenta de 3 a 4 | `rebuild` y los chips ya no existen                     |
| `share-page-achievement-source`                   | el bloque «la hazaña no lleva foto» afirma lo contrario                                                                                                               | D-08                                                    |
| `share-page-video-source`                         | ids de chips, panel de espera, textos del video (ahora en los componentes), `watch(videoState.poster)` pasa a `watch(ownImage)`, «reducir movimiento»                 | los chips se fueron y la propia se rearma en un `watch` |
| `use-share-media`                                 | los casos que esperaban `video.fail` miran `failed`                                                                                                                   | cambio pedido                                           |
| `share-copy`                                      | salen `withCode`, `withoutCode`, `changePhoto`; entra `mediaFailed`                                                                                                   | claves sin uso                                          |
| `mi-2026-page-source`, `share-resume-boot-source` | solo casos nuevos                                                                                                                                                     |                                                         |

## Quedó sin borrar

`addVideo`, `changeVideo`, `removeVideo`, `videoRecord` y `videoGallery` ya no los usa la app, pero sí `video-errors.test.ts`, que el plan no nombra. Borrarlos es sacar las cinco claves y sus líneas de la lista `labels` de ese test.

## Para el plan 05 (capturas)

1. «Poné tu foto / o video» en dos renglones y «Poné tu foto» en uno (ancho del rótulo: 7,1em).
2. La cinta angosta junto a «Sticker» a 360 y 320 px: cómo parten la cuenta y el renglón de abajo.
3. Cuánto asoma la pieza vecina (por la fórmula, unos pocos px en 390×844 y unos 44 px en 360×640) y el alto de la pieza contra el prototipo (71 % y 47 %).
4. Hazaña: el botón contra «Cerrar» y la medalla, a 360 y 320 px.
5. Los menús y la tarjeta de avisos en pantalla baja: que no se salgan del escenario.
6. «✓ sumado» dentro de «Compartir» a 320 px: puede quedar pegado al texto.
7. «Cambiar» contra la marca de duración del video.
8. El fondo desenfocado y el globo del código sobre el 17 % de abajo.

## Known Stubs

Ninguno.

## Self-Check: PASSED

Los cinco archivos creados existen y los commits `aebdba332`, `c94e9e181`, `3471211fd` y `877a1a0eb` están en la rama.
