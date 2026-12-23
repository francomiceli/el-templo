# Fase 232 · Compartir: una sola decisión — Contexto

**Fecha:** 2026-12-22 · **Estado:** diseño aprobado por Franco, listo para planificar
**Fuente visual:** `.planning/sketches/071-compartir-una-sola-decision/` (README con las 9 rondas, `proto.css`, `proto.js`, `index.html`). Vale la ÚLTIMA medida de cada cosa. `historial-rondas-1-a-5.html` es material descartado.

## Objetivo

Que poner una foto, un video o un fondo detrás de los datos sea una sola decisión en `el-templo-app/src/pages/SharePage.vue`, que la foto quede menos tapada, que las hazañas también acepten foto o video, y que el alumno pueda guardar un sticker para Instagram.

## Decisiones tomadas (no reabrir)

- **D-01 Entrada.** «Poné tu foto o video» es lo primero que se ve: terracota `#a8481f`, borde blanco, 70 px, sobre la pieza, con la cámara a la derecha («Sacar una foto» / «Grabar un video, hasta 30 segundos»). Entra con rebote y tres pulsos; nada de eso con movimiento reducido. En una hazaña sin foto va arriba de todo para no tapar la medalla.
- **D-02 Fondos.** Se cambian deslizando la pieza, con puntos y «X · deslizá para cambiar». Con foto o video propio aparece «Cambiar». Tocar el código en la pieza permite ocultarlo o mostrarlo. Hace falta una alternativa accesible a deslizar.
- **D-03 Compartir.** 66 px de alto, texto 20 px, ícono 27. Oscuro con borde mientras no haya foto o video, terracota después; siempre habilitado. «✦ +2» adentro, a la derecha. No se va el título «Compartir» por otro control: se elimina.
- **D-04 Cinta de etiquetar.** Crema `#fbf3e6` con texto `#7e4529`, copiar es solo el ícono (toque de 48 px, tilde al copiar, etiqueta accesible), sin círculo de arroba. El color crema va TAMBIÉN en «Mi 2026» (`ShareTagBand.vue` se usa en `SharePage.vue` y `Mi2026Page.vue`).
- **D-05 Sticker.** Botón a la derecha de la cinta, crema, texto 17 px. Guarda en las fotos del teléfono un PNG transparente recortado a los datos, sobre una placa redondeada `#2e2925` al 82 %. Respeta el código mostrado u oculto. Está en todas las piezas de Compartir (semana, mes, invitación, hazañas). «Mi 2026» queda afuera salvo que Franco lo pida. No suma Aura.
- **D-06 Placa** (semana, mes, invitación; foto, video y relieve). `codeBottomGap` 255 → 170. Sin foto la franja empieza en 1488 en vez de 1347. `YEAR_LAYOUT.band.top` es compartido: «Mi 2026» NO cambia, y la hazaña SIN foto tampoco; hay que separar el valor.
- **D-07 Degradé con foto o video.** Fundido al 0,82 de opacidad con `reach` 200; velo `startAbove` 500, `fullAbove` 250, alpha 0,50; sombra del título alpha 0,42 con `fadeAbove` 120. Los textos no se mueven.
- **D-08 Hazañas con foto o video.** Sin foto quedan igual. Con foto o video: medalla de 270 px (hoy 450), sin halo, abajo a la derecha, apoyada sobre los renglones de la unidad, con la contramarca a la misma escala (ojo: el tamaño de los textos vive en `font`, no solo en `size`). Los datos bajan hasta la franja con los colores de foto. Tiene que andar con sesiones, años, actividad especial y podio, y con números largos.
- **D-09 Galería única.** Una sola galería para fotos y videos: `pickMedia` en el plugin propio `TemploVideo`. Android `PickVisualMedia.ImageAndVideo`, iPhone `PHPickerFilter.any(of: [.images, .videos])`. Si vuelve una foto: enderezarla, achicarla a 1920 px, JPEG en caché. La cámara no se unifica.

## No se puede romper

- La recuperación cuando el teléfono reinicia la app (`share-resume.ts`, `boot/share-resume.ts`): tiene que reconocer `pickMedia`.
- Las apps ya instaladas sin `pickMedia` ni guardado del sticker: detectar la función nativa y caer al camino actual u ocultar el botón, sin errores.
- El Aura por compartir, el registro de foto/video/fondo (mig 0394) y la cinta sin paso extra.
- Nada de la pieza se achica al elegir foto o video. Botones de 48 px o más.
- Subir binarios como File (CapacitorHttp rompe los Blob). Los umbrales internos nunca se muestran.

## Medido en el prototipo

Pieza al entrar: 47 % de la pantalla en 360×640 y 71 % en 390×844 (la app de hoy: 21 % y 42 %).

## Pruebas humanas pendientes (no bloquean la planificación)

1. El PNG del sticker en una historia de Instagram, Android y iPhone: la foto se tiene que ver alrededor de la placa.
2. La placa en una historia, en un teléfono alto y uno corto: la barra de respuesta no tiene que tapar el código. Si lo tapa, se sube `codeBottomGap`.

## Fuera de alcance

Mandar el sticker directo a Instagram (pide un App ID de Facebook), fecha de estreno, subida de versión de la app, cualquier cambio de API o migración que no sea imprescindible, dependencias nuevas.
