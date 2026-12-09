---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 14
subsystem: el-templo-app
tags: [share, splash, prompt-queue, avisos]
requires: [223-07, 223-11, 223-12, 223-13]
provides:
  - "Variante share_piece en useAvisosStore (pedido con pieces=1, isSharePiece, sharePiece, clearPrompt)"
  - "SharePieceSplash.vue: la pieza lista a pantalla completa al abrir la app"
  - "sendPresented / withTimeout (present-piece.ts): presented con reintento"
  - "sendTextOnly y runShareLink: compartir solo el link cuando la imagen falla (arreglo previo, plan 13)"
affects: [223-15, 225, 226, 227]
key-files:
  created:
    - el-templo-app/src/modules/share/components/SharePieceSplash.vue
    - el-templo-app/src/modules/share/present-piece.ts
    - el-templo-app/src/modules/share/__tests__/share-splash-source.test.ts
    - el-templo-app/src/modules/share/__tests__/present-piece.test.ts
  modified:
    - el-templo-app/src/stores/useAvisosStore.ts
    - el-templo-app/src/stores/__tests__/avisos-store.test.ts
    - el-templo-app/src/modules/share/types.ts
    - el-templo-app/src/modules/share/share-copy.ts
    - el-templo-app/src/layouts/MainLayout.vue
    - el-templo-app/src/layouts/__tests__/main-layout-source.test.ts
    - el-templo-app/src/components/AvisoPromptDialog.vue
    - el-templo-app/src/components/ImprovementPromptDialog.vue
    - el-templo-app/src/components/RatingPromptDialog.vue
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/modules/share/send-image.ts
    - el-templo-app/src/modules/share/share-flow.ts
metrics:
  tasks: 2 (+ arreglo previo)
  completed: 2026-12-09
---

# Phase 223 Plan 14: El aviso a pantalla completa al abrir la app

La app pide el pop-up con `pieces=1`, entiende la variante `share_piece` y la presenta a pantalla completa, una vez por apertura, dentro de la misma cola de pop-ups. Hoy ninguna pieza lo dispara en producción (el registro del servidor está vacío): queda construido y probado con datos de prueba.

## Commits

- `44eb04e88` fix(223-13): Compartir solo el link cuando la imagen no se puede armar (arreglo previo)
- `c5f00a3e1` feat(223-14): el store de pop-ups entiende la pieza lista para compartir
- `d75b9ad3a` feat(223-14): aviso a pantalla completa con la pieza lista para compartir al abrir la app

## Arreglo previo (hallazgo de la revisión del plan 13)

Si la imagen no se puede armar dentro de `/compartir`, el alumno quedaba con "Reintentar" y "×" y sin forma de invitar. Ahora, en ese estado de error y solo si el contexto trae `shareUrl`, hay un botón "Compartir solo el link" (`SHARE_COPY.shareLinkOnly`).

- `sendTextOnly(text, deps?)` en `send-image.ts` reutiliza el `shareTextOnly` que ya existía (el paso 2 de la cadena): no hay otro camino. Devuelve `shared`, `canceled` o `failed` (sin menú de texto en la plataforma); nunca lanza.
- `runShareLink` en `share-flow.ts` comparte con `runShare` el mismo gesto interno (`runGesture`): `shared` sin esperarlo, menú, Aura, `shared_result`. Un evento que falla no frena al alumno.
- En la página: `onShareLink` arma el texto con `shareText` (frase y link). Si el teléfono no tiene menú de texto, copia el link (`linkCopied`); si tampoco se puede, `linkShareFailed`. Se extrajo `applyShareResult` de `onShare` (Aura) para no duplicar. No se cambió nada más de la pantalla.
- Tests: 5 de `sendTextOnly`, 4 de `runShareLink`, 3 de fuente de la página. Mutación a mano (failed por canceled) falla y se restauró.

## Cómo funciona el aviso

- `evaluate()` pide `GET /communications/me/prompt` con `params: { pieces: 1 }`. Un `kind` desconocido (servidor más nuevo que la app) se trata como "sin pop-up" y se loguea con `warn`. `share_piece` no llama a `reportEvent` (no tiene `aviso`).
- `useAvisosStore`: `isSharePiece`, `sharePiece`, `clearPrompt()` (solo `prompt = null`; no toca `evaluated` ni las tarjetas). `reset()` queda para el cierre de sesión.
- `SharePieceSplash.vue` (diálogo `maximized`, fondo `#14100d`, áreas seguras, tamaños solo con CSS): `fetchShareContext` + `composePiece` bajo un tope de 8 s. Si el alumno no es elegible, falla o tarda, no se muestra nada, se registra el error, se manda `presented` y se baja el pop-up (T-223-60). Si sale bien, abre el diálogo y recién ahí manda `presented`.
- `presented` pasa por `sendPresented`: 3 intentos en total (esperas de 2 s y 6 s), nunca lanza, se corta si el componente se desmontó. Si igual no llega, la pieza puede volver en otra apertura; en la misma apertura no se repite (`handledId` por pieza).
- "Compartir": `useSharePieceStore().open({ key, content, compact: false })` y `router.push({ name: 'compartir' })`. "Ahora no" y atrás cierran. La URL de objeto se revoca al ocultar y al desmontar. "+N" de Aura con `AuraPickup` si `auraOffer > 0` (el servidor manda 0/null si ya se cobró).
- Textos: título y bajada del servidor (`piece.title`, `piece.subtitle`; respaldo `content.kicker` y `SHARE_COPY.splashSubtitle` = "Ponele una foto tuya y compartila."), "Compartir", "Ahora no". Interpolación de texto, sin `v-html`.
- `MainLayout.vue` (+9 líneas): import, `<SharePieceSplash />` entre `PlanExpiryDialog` y `AvisoPromptDialog`, y `sharePieceStore.reset()` en la rama de cierre de sesión.
- Archivos que leían `prompt.aviso` sin mirar el `kind` y se ajustaron al sumar la variante: `AvisoPromptDialog.vue`, `ImprovementPromptDialog.vue`, `RatingPromptDialog.vue` (`PlanExpiryDialog.vue` ya comprobaba el `kind`).

## Verification

- `check.sh app`: `== app: base 32, ahora 32, nuevos 0` (corrido tras cada commit; con la 1.ª versión del store dio 3 nuevos en los tres diálogos y se corrigieron).
- eslint sin hallazgos en todos los archivos tocados; prettier aplicado.
- `vitest run` por archivo, todo verde: `avisos-store` 29 (8 nuevos), `main-layout-source` 39 (4 nuevos), `share-splash-source` 13, `present-piece` 8, `send-image` 27, `share-flow` 13, `share-page-source` 19, `share-copy` 20.
- Mutaciones a mano y restauradas: `clearPrompt()` llamando a `reset()` (falla el test), una sola espera de reintento (falla), `clearPrompt()` en "Ahora no" (falla el test de fuente).

## Deviations from Plan

- **"Ahora no" y "Compartir" no llaman `clearPrompt()` (el plan decía "Al cerrar... llamar a `clearPrompt()`").** `AddressPromptDialog` decide su "momento tranquilo" con `avisosStore.prompt === null`: si el splash bajara el pop-up al cerrarse, a los 1,5 s saldría el pop-up de dirección en la misma apertura en Mi Templo, es decir dos pop-ups encadenados (prohibido por el dueño). Los otros pop-ups tampoco limpian `prompt` al cerrarse, por la misma razón. Se mantiene `clearPrompt()` solo cuando la pieza NO se llegó a mostrar (falla de preparación: ahí no hubo pop-up y la cola queda libre) y al desmontar, si todavía es el pop-up de la pieza. Efecto lateral inocuo: `isSharePiece` queda en true hasta el cierre de sesión, y `handledId` evita reabrirlo.
- **Reintento de `presented` (plan 11 lo dejó para este plan, el plan 14 no fijaba política):** 3 intentos, esperas de 2 s y 6 s.
- **Tope de 8 s para preparar la imagen** (el plan decía "si falla o tarda"): `withTimeout`.
- **Respaldos de texto:** título `title || content.kicker` y bajada `subtitle || splashSubtitle`; se agregó `SHARE_COPY.splashSubtitle`.
- **Pruebas de comportamiento de `sendPresented`/`withTimeout`** (`present-piece.test.ts`) en lugar de solo de fuente; el splash en sí solo tiene test de fuente (no hay `@vue/test-utils`).
- Trailer de commit `Claude Sonnet 5.5` (el modelo real) en lugar de "Fable 5.2".

## Issues / riesgos

- `PushPermissionDialog` (primer arranque en el teléfono, fuera de la cola de avisos) podría coincidir con el splash en la primera apertura. Es previo y no se tocó: hoy el splash no se dispara en producción; conviene mirarlo antes de la fase 227.
- La pieza que no se puede preparar se marca como presentada (decisión del plan, T-223-60): esa semana no se vuelve a ofrecer aunque el alumno nunca la haya visto.
- No hay prueba visual ni en dispositivo: mirar el splash en iOS y Android en el UAT (proporción de la pieza con notch, la ficha de Aura sobre el botón). En desarrollo se puede forzar con un proveedor de prueba en el servidor.
- El splash no se probó montado (sin `@vue/test-utils`); la lógica de reintento y de tope sí tiene pruebas de comportamiento.

## Known Stubs

Ninguno. El servidor no ofrece ninguna pieza todavía (registro de proveedores vacío): es el comportamiento pedido por la fase.

## Self-Check: PASSED

Los 4 archivos nuevos y los modificados existen; los commits `44eb04e88`, `c5f00a3e1` y `d75b9ad3a` están en `feat/compartir-logros`.
