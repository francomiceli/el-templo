---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 10
subsystem: el-templo-app
tags: [share, capacitor, web-share, send-image]
requires: []
provides:
  - sendImage (única salida de la imagen al menú de compartir del teléfono)
  - isShareCanceled, blobToDataUrl, blobToBase64, downloadBlob como utilidades compartidas
affects: [223-11, 223-12, 223-16]
key-files:
  created:
    - el-templo-app/src/modules/share/send-image.ts
    - el-templo-app/src/modules/share/__tests__/send-image.test.ts
    - el-templo-app/src/utils/share-canceled.ts
    - el-templo-app/src/utils/blob-io.ts
    - el-templo-app/src/utils/__tests__/share-canceled.test.ts
  modified:
    - el-templo-app/src/pages/MisInvitadosPage.vue
    - el-templo-app/src/modules/bar-challenge/pages/Resultado.vue
decisions:
  - "No se instaló ni importó @capacitor/filesystem (plan 16, sin OK del dueño). package.json y lockfiles sin cambios."
  - "isShareCanceled mira también err.name (AbortError del navegador), además del mensaje."
metrics:
  tasks: 2
  tests: 32 (10 + 22)
---

# Phase 223 Plan 10: sendImage Summary

Una sola función entrega la imagen al menú de compartir del teléfono, con respaldo en cadena (imagen, solo texto con el link, descarga), distingue la cancelación y nunca lanza.

## Commits

- `cc1f6fbb6` feat(223-10): isShareCanceled y las funciones de blob salen a utilidades compartidas
- `6cb4767d2` feat(223-10): sendImage, la única salida de la imagen al menú de compartir

## Firma final (el plan 16 la modifica)

```ts
// el-templo-app/src/modules/share/send-image.ts
export const SHARE_FILE_NAME = 'el-templo.jpg'

export type SendOutcome =
  | { kind: 'shared'; target: string | null; withImage: boolean }
  | { kind: 'canceled' }
  | { kind: 'downloaded' }
  | { kind: 'failed' }

export interface SendDeps {
  isNative(): boolean
  nativeShare(opts: { text: string; dataUrl: string }): Promise<{ activityType?: string }>
  nativeShareText(opts: { text: string }): Promise<{ activityType?: string }>
  webCanShareFile(file: File): boolean
  webShare(data: { files: File[]; text: string }): Promise<void>
  webCanShareText(): boolean
  webShareText(text: string): Promise<void>
  toDataUrl(blob: Blob): Promise<string>
  download(blob: Blob, filename: string): void
}

export function defaultSendDeps(): SendDeps
export async function sendImage(blob: Blob, text: string, deps: SendDeps = defaultSendDeps()): Promise<SendOutcome>
```

`text` es la frase completa con el link adentro (el link NO va en `url`). `sendImage` no lanza nunca.

Punto de cambio del plan 16: la función interna `shareWithImage` (paso 1) y, en `SendDeps`, `nativeShare`/`toDataUrl`. El paso 2 (solo texto) y el 3 (descarga) no cambian.

## La cadena

1. Imagen + texto. Nativo: data URL por `Share.share({ title, text, url, dialogTitle })`. Navegador: `navigator.share({ files, text })` con un `File` JPEG `el-templo.jpg`, si `canShare` acepta archivos.
2. Si el paso 1 falla por algo que NO es cancelación (o el navegador no comparte archivos): solo el texto con el link (`nativeShareText` sin `url` ni `files`, o `webShareText`).
3. Si el paso 2 también falla o no hay con qué compartir texto: descarga de `el-templo.jpg`.
4. Si la descarga lanza: `failed`.

En cualquier paso, una cancelación corta la cadena: sin reintento, sin descarga, sin error.

Cómo reporta la cancelación cada plataforma (leído del plugin instalado y cubierto con test): iOS y Android rechazan con "Share canceled" (`SharePlugin.swift:63`, `SharePlugin.java:60`); el navegador rechaza con `AbortError`. En Android el rechazo de la imagen es "Unsupported url" y NO es cancelación: va al paso 2.

## Qué tiene que mostrar la pantalla (plan 12)

| Resultado | Qué pasó | Qué mostrar |
|---|---|---|
| `shared`, `withImage: true` | El menú se abrió con la imagen y el alumno eligió una app | Nada (o un cierre discreto). Si `target` viene, es opcional (D-30): nunca condicionar nada a que exista |
| `shared`, `withImage: false` | El teléfono rechazó la imagen (caso normal en Android hasta el plan 16) y el alumno compartió el texto con el link | Nada de error: el link salió. Opcional y sobrio: aviso corto de que se compartió el link sin la imagen |
| `canceled` | El alumno cerró el menú sin elegir | Nada. Ni aviso, ni descarga, ni error. Dejar la pantalla como estaba y el botón activo |
| `downloaded` | No se pudo abrir el menú: se guardó la imagen | Aviso: se guardó la imagen en el teléfono, para que la comparta desde ahí. Es el único caso con aviso de "no pudimos abrir el menú" |
| `failed` | No se pudo ni compartir ni descargar | Aviso de error con la acción de reintentar |

Aura o cualquier acreditación por compartir: solo con `shared`. Con `canceled`, `downloaded` y `failed` no se manda el evento de compartido.

## Desviaciones del plan

- `isShareCanceled` revisa `err.name` además de `err.message`. Es un superconjunto de la regla vieja (Mis invitados se comporta igual) y cubre un `AbortError` cuyo mensaje no diga "abort" ni "cancel".
- Mensajes de commit con `Co-Authored-By: Claude Sonnet 5.5` (el modelo real que ejecutó), no el de las reglas.

## Verificación

- `check.sh app`: `== app: base 31, ahora 31, nuevos 0`.
- eslint y prettier sin errores en los siete archivos.
- `vitest`: `share-canceled.test.ts` 10 casos, `send-image.test.ts` 22 casos, todos verdes.
- Mutación: cambiando a mano el chequeo de cancelación del paso 1, fallan 3 tests; saltando el paso de solo texto, fallan 9. Restaurado.
- `grep` sin `@capacitor/filesystem`, `instagram://`, `whatsapp://`, `console.`, `any`. `Share.share` solo aparece en `send-image.ts` dentro de `modules/share`.

## Known Stubs

Ninguno. `sendImage` todavía no tiene ningún llamador: lo usa el plan 12.

## Riesgos y limitaciones

- Android: hasta el plan 16 el menú se abre sin la imagen (solo texto y link). Es el comportamiento previsto y aceptado.
- Web: si `navigator.share` con archivos falla por perder la activación del gesto (`NotAllowedError`) tras componer la imagen, cae al texto y luego a la descarga. Es lo esperado, no hay forma de distinguirlo de otros rechazos.
- Las respuestas reales de `activityType` en dispositivos no se probaron (no hay dispositivo): los tests usan dependencias falsas.

## Self-Check: PASSED
