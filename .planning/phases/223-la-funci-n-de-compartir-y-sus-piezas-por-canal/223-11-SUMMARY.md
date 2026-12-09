---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 11
subsystem: el-templo-app
tags: [share, photo, api-client, pinia, camera]
requires: [223-06, 223-07, 223-08]
provides:
  - "useSharePhoto: foto de la pieza (cámara, galería, archivo) solo en memoria"
  - "fetchShareContext, postShareEvent, cleanShareTarget"
  - "buildPieceSpec y PendingPiece"
  - "useSharePieceStore (pending, open, clear, reset)"
  - "ensureCameraPermission compartida (utils/camera-permission)"
affects: [223-12, 223-13, 223-14]
key-files:
  created:
    - el-templo-app/src/utils/camera-permission.ts
    - el-templo-app/src/modules/share/useSharePhoto.ts
    - el-templo-app/src/modules/share/share-api.ts
    - el-templo-app/src/modules/share/piece-spec.ts
    - el-templo-app/src/stores/useSharePieceStore.ts
    - el-templo-app/src/modules/share/__tests__/share-photo-source.test.ts
    - el-templo-app/src/modules/share/__tests__/use-share-photo.test.ts
    - el-templo-app/src/modules/share/__tests__/share-api.test.ts
    - el-templo-app/src/modules/share/__tests__/piece-spec.test.ts
    - el-templo-app/src/stores/__tests__/share-piece-store.test.ts
  modified:
    - el-templo-app/src/composables/useProfilePhoto.ts
metrics:
  tasks: 2
  completed: 2026-12-09
---

# Phase 223 Plan 11: Foto, cliente de la API y store de la pieza Summary

Las piezas de datos de la pantalla de compartir: la foto opcional que vive solo en memoria, el cliente de las dos rutas del servidor, el armado del contrato con el interruptor del código y el store que recuerda qué pieza se va a compartir.

## Commits

- `4adeb7f31` feat(223-11): useSharePhoto, la foto de la pieza solo en memoria
- `87b336f89` feat(223-11): cliente de la API de compartir, buildPieceSpec y store de la pieza pendiente

## Nombres y firmas (los usan los planes 12, 13 y 14)

### `src/modules/share/useSharePhoto.ts`

```ts
export const SHARE_PHOTO_MAX_SIDE = 1920
export const SHARE_PHOTO_QUALITY = 0.85
export const SHARE_PHOTO_MAX_BYTES = 15 * 1024 * 1024
export function fitWithin(width, height, maxSide): { width: number; height: number } // puro, no agranda
export function useSharePhoto(): {
  photo: Ref<string | null>      // data URL JPEG (lo que recibe composePiece como `photo`) o null
  picking: Ref<boolean>
  error: Ref<string | null>      // mensaje listo para mostrar (photoErrorMessage)
  isNative: boolean
  pickFromCamera(): Promise<boolean>   // nativo
  pickFromGallery(): Promise<boolean>  // nativo
  pickFromFile(file: File): Promise<boolean>  // web: <input type="file">
  clear(): void     // saca la foto y el error (botón "Sacar foto")
  cleanup(): void   // al salir de la pantalla: suelta la foto y descarta lo que llegue tarde
}
```

- Cada `pick*` devuelve `true` solo si quedó una foto nueva. Cancelar devuelve `false` con `error` en `null` y la foto anterior intacta. Permiso negado: `error` con el mensaje de `photoErrorMessage({ code: 'PERMISSION' })` ("...Podés habilitarlo en los ajustes del teléfono o elegir una foto de la galería."). Otro fallo: `error` con "No pudimos procesar la foto. Probá con otra.". En todos los fallos `photo` queda como estaba.
- Mientras `picking` es `true`, otro `pick*` no hace nada (devuelve `false`).
- Una foto que llega después de `cleanup()` se descarta.
- Nativo: `Camera.getPhoto` con `Base64`, `quality: 85`, `width/height: 1920`, `correctOrientation: true`, `saveToGallery: false`; la cámara pide permiso, la galería no. Web: rechaza no-imagen y más de 15 MB, reduce por canvas a lado mayor 1920 y JPEG 0,85.
- Quien dibuja usa `photo.value` directamente como `composePiece(spec, { photo: photo.value, gender })`.

### `src/modules/share/share-api.ts`

```ts
export type ShareEventName = 'presented' | 'opened' | 'shared' | 'shared_result'
export interface ShareEventResult { auraAwarded: number }
export function cleanShareTarget(target: unknown): string | null  // trim, 100 máx, [A-Za-z0-9._:-]; null si queda vacío
export function fetchShareContext(key: PieceKey | null): Promise<ShareContext>
  // GET /members/share/context, params { kind, ref } solo con pieza
export function postShareEvent(key: PieceKey, event: ShareEventName, target?: string | null): Promise<ShareEventResult>
  // POST /members/share/events, cuerpo { kind, ref, event, target? }
```

Los tipos son los de `223-06-SUMMARY.md` (`ShareContext` está en `types.ts`, plan 08). Las funciones NO atrapan errores. Quien llama decide: `opened`, `shared` y `shared_result` se tragan y se loguean con `createLogger()` (el alumno comparte igual); `presented` del aviso a pantalla completa el plan 14 tiene que reintentarlo (el plan 11 no define la política de reintento, solo expone la función).

### `src/modules/share/piece-spec.ts`

```ts
export interface PendingPiece { key: PieceKey; content: PieceContent; compact: boolean }
export function buildPieceSpec(piece: PendingPiece, context: ShareContext, withCode: boolean): PieceSpec
```

`invite.code` sale en `null` con `withCode = false` (cuenta y accesos se conservan, D-14). `content.routes` se recorta a 4. Lanza si `context.eligible` es `false`: quien llama debe mirar `eligible` antes y no armar nada para menores.

### `src/stores/useSharePieceStore.ts`

`defineStore('sharePiece', setup)`: `pending: Ref<PendingPiece | null>`, `open(piece)`, `clear()`, `reset()`. Sin persistencia y sin ningún campo de foto. El `reset()` se cablea en el logout en el plan 14 (toca `MainLayout.vue`). Los planes 12 a 14 tienen que guardar el contexto del servidor (`ShareContext`) donde les convenga: el store no lo guarda ni lo expone, porque el plan no lo pedía; quien lo pide es la pantalla con `fetchShareContext`.

El interruptor "Mostrar mi código" no se guarda en ningún lado en este plan (es estado de la pantalla, prendido por defecto, D-14). Si el plan 12 decide recordarlo, que sea un booleano y nada más.

## Verificación

- `check.sh app`: `== app: base 31, ahora 31, nuevos 0` (corrido tras cada tarea).
- eslint sin hallazgos en los 11 archivos tocados. El hook de pre-commit (Prettier) pasó en los dos commits.
- `vitest run` por archivo, todo en verde: `share-photo-source.test.ts` 8, `use-share-photo.test.ts` 16, `piece-spec.test.ts` 11, `share-api.test.ts` 16, `share-piece-store.test.ts` 8 (59 casos).
- Mutaciones hechas a mano y restauradas: `saveToGallery: true` y cancelar tratado como error (3 tests fallan); `TARGET_MAX_LENGTH` 100 a 1000 y sin recorte de rutas a 4 (3 tests fallan).

## Deviations from Plan

- **Tests de más.** El plan pedía un test de fuente y dos de armado/store. Se sumaron `use-share-photo.test.ts` (comportamiento con el plugin de cámara simulado: cancelar, permiso negado, `cleanup`, foto tardía, pedido doble) y `share-api.test.ts` (rutas, cuerpos, `target`, y que ningún pedido lleve la foto). Los pidió el encargo del plan.
- **`useSharePhoto` suma protecciones no pedidas** (Rule 2): `picking` evita dos cámaras a la vez y un contador de generación descarta una foto que llega después de `cleanup()` (si no, la foto volvería a quedar en memoria tras salir de la pantalla).
- **Exportados extra** que el plan no nombraba: `cleanShareTarget` y `fitWithin` (puros, para poder probarlos), y las tres constantes `SHARE_PHOTO_*`.
- **Archivo con rechazo web:** un archivo que no es `image/*` usa el mensaje de formato ("Ese formato no se puede abrir. Elegí una foto JPG o PNG."); más de 15 MB o fallo de canvas usan los mensajes de `photoErrorMessage` existentes. No se agregaron textos nuevos.
- Trailer de commit `Claude Sonnet 5.5` (el modelo real) en vez de "Fable 5.2".
- Una prueba de `postShareEvent.length` quedó descartada: con un parámetro opcional no prueba nada.

## Notas / riesgos

- `Timer.vue` del Desafío de la Barra tiene su propio `ensureCameraPermission` y no se tocó (el plan solo movía el de la foto de perfil).
- No se replicó el guardián de "WebView muerto durante la cámara" del Desafío de la Barra (usa `localStorage`, prohibido para la foto). Si Android mata la app mientras se saca la foto, la pantalla vuelve sin foto: el alumno la elige de nuevo.
- `loadImage` (de `canvas-compose`) pone los primeros 64 caracteres de la fuente en su mensaje de error. En la web se le pasa una URL `blob:` y el log solo lleva el nombre del error, así que nada de la foto llega a un log.
- La política de reintento de `presented` (plan 07: si no llega, el aviso se repite) queda para el plan 14, que es quien lo dispara.

## Known Stubs

Ninguno.

## Self-Check: PASSED

Los diez archivos nuevos y el modificado existen; los commits `4adeb7f31` y `87b336f89` están en `feat/compartir-logros`.
