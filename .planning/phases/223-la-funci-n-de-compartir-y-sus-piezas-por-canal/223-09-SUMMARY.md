---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 09
subsystem: el-templo-app
tags: [share, canvas, compose, image, figure]
requires: [223-08]
provides:
  - "composePiece(spec, { photo, gender }): Promise<Blob>"
  - "utils/canvas-compose: loadImage, toImageSrc, coverRect, drawCover, ensureFonts, canvasToJpegBlob, releaseImage"
  - "modules/share/figure-canvas: figureFit, measureFigureBox, drawFigure"
affects: [223-11, 223-12]
key-files:
  created:
    - el-templo-app/src/utils/canvas-compose.ts
    - el-templo-app/src/utils/__tests__/canvas-compose.test.ts
    - el-templo-app/src/modules/share/figure-canvas.ts
    - el-templo-app/src/modules/share/compose-piece.ts
    - el-templo-app/src/modules/share/__tests__/figure-canvas.test.ts
    - el-templo-app/src/modules/share/__tests__/compose-piece.test.ts
    - el-templo-app/src/modules/share/__tests__/compose-piece-source.test.ts
  modified:
    - el-templo-app/src/modules/bar-challenge/composables/useImageComposer.ts
metrics:
  tasks: 3
  files: 8
  completed: 2026-12-09
---

# Phase 223 Plan 09: El generador único de la imagen de la pieza

`composePiece` arma el JPEG de 1080 x 1920 de cualquier pieza, con o sin foto, sin red ni stores. Las funciones de base del canvas se extrajeron del Desafío de la Barra, que ahora las importa.

## Commits

- `ad27fae96` feat(223-09): funciones de canvas compartidas, extraídas del Desafío de la Barra
- `ab1ddf802` feat(223-09): la figura de frente en canvas con las zonas resaltadas
- `4cc9c239d` feat(223-09): composePiece, el generador único de la imagen de la pieza

## Firma que usa el plan 12

```ts
// el-templo-app/src/modules/share/compose-piece.ts
export interface ComposePieceOptions {
  photo: string | null   // data URL o base64 pelado (se completa como JPEG), o null = sin foto
  gender: string | null  // solo elige la silueta ('female' = mujer, el resto = hombre)
}
export function composePiece(spec: PieceSpec, options: ComposePieceOptions): Promise<Blob>
```

- Devuelve un `Blob` `image/jpeg`, calidad 0.85, lienzo 1080 x 1920 (`PIECE.canvas`).
- La foto es un string, no un `File`: quien llama convierte lo que eligió el alumno a data URL (o a un `blob:` propio, que tiene que revocar él). `composePiece` no la guarda, no la sube y no la registra; libera sus imágenes y deja el lienzo en 0 x 0 al terminar (también si falla). Mientras la foto viva en el store de la pantalla, el store no debe persistir.
- Rechaza (promesa resuelta con error, nunca colgada) en tres casos, siempre con `logger.error` de `createLogger('share-compose')`, sin la foto y sin el contenido:
  - `Error('No se pudo leer la foto elegida')` si la foto no decodifica;
  - `Error('Canvas 2D no disponible')`;
  - `Error('canvas.toBlob devolvió null')`.
- Cada recurso opcional tiene salida y la pieza se arma igual (con `logger.warn`): logo que no carga (sale sin logo), fondo sin foto (color `#3a1e10` más el degradado), silueta (sale sin mapa).
- Las fuentes se esperan con tope de 4 segundos (`ensureFonts`): si una no llega se dibuja con la de respaldo, sin colgar.
- Quien muestre el error al alumno puede usar `SHARE_COPY.composeError` (plan 08).

También exporta `fontSizeOf(font)` (lo usan los tests).

## Qué dibuja y dónde

- Con foto: `drawCover` centrado y velo `PIECE.veilWithPhoto` (siempre que hay foto). Sin foto: `/agora-olimpo.webp` anclado en 22% / 38% con `sepia(.55) saturate(.7) contrast(1.05)` (solo si el navegador soporta `ctx.filter`) y el degradado `PIECE.noPhoto.gradient`.
- Logo `PIECE.logo` con alto proporcional.
- Línea de invitación (`layout.cta`): filete y renglones, tramos destacados en Montserrat 800 `#f3c9ae`; el renglón entero se achica en horizontal si un tramo no partible no entra.
- Bloque de datos de abajo hacia arriba desde `layout.data.bottom`: nombres de rutas con su rótulo, número con unidad (la última línea de la unidad a la base del número; admite varias líneas), rótulo de la pieza (se parte en renglones si no entra en el ancho). Todo texto que aun así no entre se achica en horizontal hasta el ancho disponible: nada se sale ni se corta.
- Mapa de músculos (`layout.figure`): silueta de la app (`anatomia.json`, vista de frente) contra el margen derecho, con las zonas de `litZonesOf` resaltadas.
- Espaciado entre letras: `ctx.letterSpacing` si existe, letra por letra si no (`drawSpaced`).

## Funciones de base (`utils/canvas-compose.ts`)

`loadImage`, `toImageSrc` (antes `normalizeBase64`), `coverRect` (pura, con anclas), `drawCover`, `ensureFonts`, `canvasToJpegBlob` y `releaseImage` (suelta una imagen). `useImageComposer.ts` las importa; su firma (`composeWithFrame`, `ComposeOptions`), textos y calidad no cambian, y `Resultado.vue` no se tocó.

## Deviations from Plan

- **Nombres de `PIECE`:** el plan habla de `PIECE.veilPhoto` y `PIECE.veilNoPhoto`; lo construido en el plan 08 es `PIECE.veilWithPhoto` y `PIECE.noPhoto.gradient`. Se usó lo construido.
- **Rutas del fondo y del logo:** viven en `PIECE` (`PIECE.noPhoto.image`, `PIECE.logo.src`), no están escritas en `compose-piece.ts` (el criterio de aceptación admitía este caso).
- **Piel en la figura:** `drawFigure` pinta los grupos no musculares (cabeza, pelo, manos, pies...) con el color base y trazo fino, como hace el sketch y `BodyFigure`, en vez de omitirlos; nunca se resaltan.
- **Extras en las funciones de base** (suman, no cambian lo existente): `releaseImage`, tope de 4 s en `ensureFonts` y recorte por fuente de origen en `drawCover` (el pixel resultante en el Desafío de la Barra es el mismo, con diferencias de remuestreo imperceptibles).
- **Rótulo de la pieza en varias líneas:** con el ancho de 708 px y 31.5 px con espaciado, "MI SEMANA DE ENTRENAMIENTO" puede no entrar en una línea; se parte con `wrapSegments` (el plan no lo pedía; sin esto se habría achicado).
- **Sin sombra del número:** el sketch pone `text-shadow` al número grande; no está en `PIECE` y el velo ya garantiza la lectura, así que no se dibujó.
- **Alineación vertical:** la base del número usa la métrica de Montserrat (0.0315 em sobre la base de su caja de `line-height` .78); la unidad se alinea a esa base, no a 6 px por encima como en el CSS del sketch (el plan pedía "alineada a la base del número").
- **Tests extra:** además de los pedidos, `compose-piece.test.ts` (34 casos con canvas, imágenes y `document` simulados). Atribución de commit: la del entorno (`Claude Sonnet 5.5`).

## Verification

- `check.sh app`: `== app: base 31, ahora 31, nuevos 0`.
- eslint y prettier sin hallazgos en los archivos tocados.
- `vitest run` por archivo: `canvas-compose` 9, `figure-canvas` 14, `compose-piece` 34, `compose-piece-source` 10 (más los 46 del plan 08, todos verdes).
- Mutaciones a mano que los tests detectan: quitar el achique de texto (4 fallan), no liberar imágenes (2 fallan), saltear la rama con foto (4 fallan), agregar la foto a un log (1 falla).
- Casos cubiertos: sin foto, foto vertical, foto apaisada, 0 / 4 / más de 4 rutas, nombre de una palabra larguísima, sin línea de invitación, línea de 1 y de 2 renglones, código imposible de partir, número largo, sin mapa, con y sin `letterSpacing`, foto corrupta, logo / fondo / silueta que no cargan, `toBlob` nulo, sin contexto 2D, sin pedidos de red.

## Known Stubs

Ninguno.

## Issues for later

- No hay prueba visual: los tests usan un canvas simulado. Hay que mirar la pieza real en el teléfono (Android e iOS) durante el UAT del plan 12: sobre todo la posición vertical de los renglones (se dibujan con `textBaseline = 'middle'`), el mapa y el rótulo en varios renglones.
- Safari/WebView sin `ctx.filter` dibuja el fondo sin sepia (el degradado terracota cubre casi todo igual).
- El Desafío de la Barra no se probó en pantalla: solo se cambió de dónde importa sus funciones de base; el resultado esperado es el mismo.
- Con rutas de nombres muy largos y 4 rutas el bloque de datos crece hacia arriba sin tope; con el ancho real de 708 px da pocas líneas, pero no hay límite de renglones.

## Self-Check: PASSED

Los siete archivos nuevos y `useImageComposer.ts` modificado existen; los tres commits están en `feat/compartir-logros`.
