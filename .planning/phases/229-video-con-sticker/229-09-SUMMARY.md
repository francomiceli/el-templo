---
phase: 229-video-con-sticker
plan: 09
subsystem: app/share
tags: [video, share-page, template]
requires: [229-08]
provides: [SharePage con video]
affects: [229-10]
key-files:
  created:
    - el-templo-app/src/modules/share/__tests__/share-page-video-source.test.ts
  modified:
    - el-templo-app/src/pages/SharePage.vue
requirements: [VS-01, VS-02, VS-03, VS-04, VS-05]
---

# Phase 229 Plan 09: pantalla de Compartir con video Summary

`SharePage.vue` ofrece «Poné tu video» (grabar o galería) en invitación, semana y mes dentro de la app instalada; arma el video con espera cancelable y abre el menú con el MP4.

## Hecho

- Chip `share-video` (+ `share-remove-video`), fila `share-video-record` / `share-video-gallery` con `videoHint`; abrir una fila cierra la otra.
- Vista previa: el cuadro del video entra como foto (`photoState.photo.value ?? videoState.poster.value`) y lleva la marca `share-video-badge` (duración `m:ss`, tope 0:30, `aria-hidden`).
- Panel de espera `share-video-building` (`role="status"`, avance, barra por estilo en línea con transición corta y `prefers-reduced-motion`, `Cancelar`). «Compartir» queda deshabilitado mientras se elige o arma.
- `onShare`: si hay video, `shareVideoPiece` (sticker, `videoState.build`, `runShareVideo`) dentro del mismo `try/catch/finally` con `sharing`; sin video el código es el de antes. Falla del sticker: `videoFailed`; `failed` al compartir: `videoShareFailed`.
- Foto y video excluyentes (dos `watch`); avisos del video copiados a la caja `notice`; `videoState.cleanup()` en `onBeforeUnmount`; `rememberVideo(source)` vacío para el plan 10.
- Todos los textos de `SHARE_COPY`.

## Commits

- `2cf0560a3` feat(229-09): pantalla de Compartir con video
- (este resumen) docs(229-09)

## Verificación

- 5 archivos de fuente de la página (video, página, hazañas, franja, foto): 82 tests en verde.
- Suite entera de la app: 322 archivos, 7436 tests, todo verde.
- eslint sobre `SharePage.vue` y el test nuevo: limpio.
- `check.sh app`: `app total 13 nuevos 0`.
- Plantilla compilada con `@vue/compiler-sfc`: 0 errores de parseo y 0 de plantilla.
- Mutaciones (revertidas): sin `videoState.cleanup()` falla 1 test; cambiando `videoState.build(` por otra llamada falla el orden sticker/armado/menú.

## Tests viejos tocados

Ninguno. El plan permitía ajustar el del `watch`, pero `share-page-achievement-source` fija `photo: photoState.photo.value` y el `watch([photoState.photo, withCode, relief])`. Para no tocarlos: el compositor recibe `photoState.photo.value ?? videoState.poster.value` (equivalente porque son excluyentes) y el cuadro del video tiene su propio `watch(videoState.poster, ...)`.

## Supuestos

- Grupo de relieves: se oculta con `v-show="!videoState.video.value"` junto al `v-if="!photoState.photo.value"` ya existente (los tests viejos piden ese `v-if` exacto).
- «Reintentar» del aviso solo aparece si hay un video elegido (`Notice.retry`): un fallo del selector sin video no ofrece reintentar el compartir de la imagen.
- El panel de espera va en la bandeja, arriba del aviso y de «Compartir», no encima de la pieza.
- Un aviso de video exitoso (video elegido) limpia el aviso previo de la página.

## Desvíos

- La tarea 1 (test) y la 2 (pantalla) se commitearon juntas; no se observó el rojo previo por separado.
- No hay cambio en `share-page-source.test.ts`.

## Para el plan 10

- `rememberVideo(source)` en `SharePage.vue` está vacía: ahí va el punto de retorno. La recuperación debe llamar `videoState.adopt(picked)`. `choosingVideo` bloquea un segundo toque.
- La vista con video no se pudo mirar (el plugin no existe en web); solo cubren los tests de fuente y la compilación de la plantilla.

## Sin compilar

Nada nativo en este plan.

## Self-Check: PASSED
