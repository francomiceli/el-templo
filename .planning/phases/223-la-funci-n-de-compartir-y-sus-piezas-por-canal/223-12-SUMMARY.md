---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 12
subsystem: el-templo-app
tags: [share, page, aura, router]
requires: [223-09, 223-10, 223-11]
provides:
  - "SharePage.vue: pantalla Compartir (ruta `compartir`, sketch 056 variante A con D-29)"
  - "runShare(input, deps): evento + menú del teléfono + resultado"
  - "AuraPickup.vue: ficha de Aura sobre el botón"
affects: [223-13, 223-14, 223-15]
key-files:
  created:
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/modules/share/share-flow.ts
    - el-templo-app/src/modules/share/components/AuraPickup.vue
    - el-templo-app/src/modules/share/__tests__/share-flow.test.ts
    - el-templo-app/src/modules/share/__tests__/share-page-source.test.ts
  modified:
    - el-templo-app/src/router/routes.ts
    - el-templo-app/src/modules/share/share-copy.ts
    - el-templo-app/src/modules/share/__tests__/share-copy.test.ts
metrics:
  tasks: 2
  completed: 2026-12-09
---

# Phase 223 Plan 12: La pantalla Compartir

Una pantalla oscura a pantalla completa, con la pieza grande y un solo botón "Compartir" que abre el menú del teléfono. Sin botones por canal ni nada de Meta.

## Commits

- `605a1db60` feat(223-12): runShare, el gesto del botón Compartir, y el pickup de Aura
- `f849b3931` feat(223-12): pantalla Compartir a pantalla completa con un solo botón y su ruta

## Cómo se abre la pantalla (planes 13, 14 y fases 225 a 227)

1. Cargar la pieza en el store y navegar:

```ts
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
useSharePieceStore().open({
  key: { kind: 'invite', ref: 1 },   // PieceKey
  content: { kicker, hero: { value, unit }, routes: [], messageLead }, // PieceContent
  compact: true,                     // true = línea de invitación corta (pieza de invitación)
})
void router.push({ name: 'compartir' })   // path: /compartir
```

- **Ruta:** `compartir` (`/compartir`), hija protegida de `/`. Sin parámetros ni query: TODO sale del store.
- **Qué tiene que estar cargado:** solo `useSharePieceStore().pending` (un `PendingPiece`). Si está vacío, la pantalla hace `router.replace('/')`.
- **Lo que la pantalla pide sola:** `fetchShareContext(key)` (código, link, cuenta de la sede, accesos, `auraOffer`, `eligible`). No hace falta pasarlo.
- **Al salir:** la pantalla limpia `pending` (`store.clear()`), suelta la foto y revoca la URL de la imagen. Para volver a compartir hay que llamar de nuevo a `open(...)`.
- **Sin registrar todavía** en menús ni enlazada desde "Mis invitados" (plan 13).
- `messageLead` es la frase que acompaña a la imagen; la pantalla le agrega el link (`shareText`).

## Qué hace

- Barra superior de 54 px con "×" y "Compartir". La "×" vuelve atrás o, sin historial, a `/`.
- Pieza en una caja 9:16 que ocupa el espacio libre, dimensionada solo con CSS (sin medir el DOM).
- Arranca sin foto con el chip "Poné tu foto". Nativo: se abren dos opciones en línea (cámara o galería). Web: `<input type="file" accept="image/*">`. Con foto: "Cambiar foto" y "Sacar foto".
- Chip-interruptor "Mostrar mi código" (`role="switch"`, prendido por defecto, solo si el contexto trae código). Foto o interruptor vuelven a armar la imagen (un contador de turno descarta el resultado de un armado viejo).
- Aviso de etiquetar (`tagHint`) sobre el botón; no aparece si la sede no tiene cuenta.
- Botón "Compartir" deshabilitado mientras se arma la imagen o se comparte. `AuraPickup` flota sobre el botón con "✦ +N" mientras la pieza ofrece Aura y no se tocó; si el servidor acreditó, pasa a "✓ sumado"; si no acreditó (ya cobrada o Aura apagada), desaparece.
- Al tocar Compartir: `runShare` manda `shared` (D-31) sin esperarlo, abre el menú, recién después espera la respuesta (Aura) y reporta la app elegida si el teléfono la dio.
- Resultado: `canceled` y `shared` (con o sin imagen) no muestran nada; `downloaded` copia el texto con el link y avisa ("Guardamos la imagen..."), con o sin link copiado; `failed` muestra "No pudimos compartir la imagen. Probá de nuevo." con "Reintentar". Con Aura acreditada se refresca el perfil (`refreshProfile`, sin esperar).
- Estados: contexto cargando (spinner), contexto fallido o sin conexión (mensaje + Reintentar, sin salir), generando (spinner sobre la pieza, botón deshabilitado), error al armar (mensaje + Reintentar, la imagen vieja se descarta), doble toque (un solo menú y un solo evento), salir a mitad de la generación (`disposed` y el turno impiden escribir estado después de salir), menor de 18 (`eligible: false` => se lo saca de la pantalla sin mostrar la pieza).

## Deviations from Plan

- **Pickup de Aura con el material de la app, no el radial del sketch.** El plan describía un fondo radial dorado; el sketch lo marca como provisorio ("el definitivo es el que se usó en la fase 220.1") y el pedido del dueño fue reutilizar el estilo existente. `AuraPickup` usa la ficha marfil con filete dorado y chispa de `EncuentroCta` (mismas variables `$pd-*`), altura 26, radio 13, sombra suave, flota 2,4 s salvo movimiento reducido.
- **Sin `$q.notify` ni `q-menu`.** Los toasts de Quasar (z-index 9500) y los menús (6000) quedan DETRÁS de una pantalla con z-index 9999. Los avisos de resultado van en línea sobre el botón, y las opciones de cámara/galería son chips en línea.
- **Contexto fallido: pantalla de error con reintento** en vez de "aviso y volver atrás" (pedido del dueño: estado de "sin conexión" visible y recuperable). Para `eligible: false` se sale sin aviso (el plan decía un aviso).
- **Textos:** `SHARE_COPY.addPhoto` pasó de "Sumar una foto" a "Poné tu foto", `changePhoto` a "Cambiar foto" y `removePhoto` a "Sacar foto" (decisión del dueño para esta pantalla). Se agregaron `showCode` ("Mostrar mi código"), `contextError`, `shareFailed`, `retry`, `close` y `pieceAlt`. `withCode` y `withoutCode` quedan sin uso en la pantalla.
- **Aviso por `shared` sin imagen:** no se muestra ninguno (el plan lo dejaba opcional): el link salió, no es un error.
- **Pickup tras el primer toque:** desaparece si el servidor no acreditó (el Aura de la pieza se consume con el primer toque, D-31), en vez de seguir mostrando "+N".

## Verification

- `check.sh app`: `== app: base 31, ahora 31, nuevos 0`.
- eslint y prettier sin hallazgos en los archivos tocados.
- `vitest run` por archivo: `share-flow` 11 casos, `share-page-source` 16, `share-copy` 20 (todos verdes). Mutación a mano: hacer esperar el evento antes de abrir el menú hace fallar el test del orden (restaurado).
- Criterios de aceptación: `revokeObjectURL` 2, `cleanup()` 1, `copyWithFallback` 2, `SHARE_COPY.` 18, sin medición del DOM, sin `Share.share`, sin esquemas de apps.

## Known Stubs

Ninguno.

## Issues for later

- No hay prueba visual ni en dispositivo: hay que mirar la pantalla real (iOS y Android) en el UAT: tamaño de la pieza con teclado/notch, chips con salto de línea, y el pickup sobre el botón.
- Android sigue abriendo el menú solo con texto y link hasta el plan 16.
- `Resultado.vue` del Desafío de la Barra usa `$q.notify` bajo una pantalla con z-index 9999: sus avisos probablemente quedan tapados. No se tocó.
- El Aura se refresca con `refreshProfile()` (el store solo tiene `setAuraEarned` con valor absoluto y la API devuelve el delta).
- `useSharePhoto.ts` no pasa `prettier --check` (ajeno, del plan 11, sin tocar).

## Self-Check: PASSED

Los cinco archivos nuevos y los tres modificados existen; los dos commits están en `feat/compartir-logros`.
