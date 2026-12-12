---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 14
subsystem: app (el-templo-app), compartir
tags: [tanda, splash, presented, A11, tdd]
requires: ["227-13"]
provides:
  - "SharePieceSplash.vue prepara y muestra la tanda con ShareSplashBatch (D-05, D-07)"
  - "isRejectedByServer + sendPresented sin reintento ante 4xx (salvo 429)"
  - "RunShareResult.rejected y aviso corto de semana/mes cerrados (A11)"
affects: ["227-14b"]
key-files:
  modified:
    - el-templo-app/src/modules/share/present-piece.ts
    - el-templo-app/src/modules/share/share-flow.ts
    - el-templo-app/src/modules/share/share-copy.ts
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/modules/share/components/SharePieceSplash.vue
    - el-templo-app/src/modules/share/__tests__/present-piece.test.ts
    - el-templo-app/src/modules/share/__tests__/share-flow.test.ts
    - el-templo-app/src/modules/share/__tests__/share-copy.test.ts
    - el-templo-app/src/modules/share/__tests__/share-page-source.test.ts
    - el-templo-app/src/modules/share/__tests__/share-splash-source.test.ts
    - el-templo-app/src/modules/share/__tests__/hazana-splash-source.test.ts
decisions:
  - "Un presented por aviso mostrado, al mostrar la tanda; sin endpoint nuevo"
  - "omit() ya no baja la cola; la cola se baja solo si no queda ningun aviso (o si el unico aviso, el ano, falla)"
metrics:
  tests_total_app: 5690 pasan, 2 rojos ajenos (level-display)
---

# Fase 227 Plan 14: la tanda se muestra al abrir la app

`SharePieceSplash.vue` ahora observa `avisosStore.sharePieces`: el año va solo con su presentación de siempre; todo lo demás se prepara junto y se muestra en `ShareSplashBatch`. Más dos bordes: un 4xx de `presented` no se reintenta, y un 400 del `shared` de semana o mes avisa que no suma Aura.

## Qué se hizo

- `present-piece.ts`: `isRejectedByServer(err)` (error de axios con 400 a 499 salvo 429). `sendPresented` corta al primer intento en ese caso (log.warn una vez, devuelve false). Red cortada, 5xx y 429 se siguen reintentando (3 intentos).
- `share-flow.ts`: `RunShareResult.rejected` (el evento `shared` volvió con 400). `runShare` y `runShareLink` lo propagan; `shared` sigue sin lanzar ni frenar al alumno.
- `share-copy.ts`: `periodClosedWeek` y `periodClosedMonth` (textos del plan, tal cual). `SharePage.vue`: `periodClosedNotice(rejected)` (tono `info`) en los dos caminos (`onShare`, `onShareLink`); los avisos de «guardada» o «falló» del envío lo pisan si corresponden.
- `SharePieceSplash.vue` (reescrito el cableado):
  - `watch(avisosStore.sharePieces, immediate)`: vacío no hace nada; un `year` solo va a `prepareYear` (misma lógica de 225, ahora con `clearPrompt` propio si falla porque es el único aviso); lo demás a `prepareBatch`.
  - `prepareBatch`: `batchIdOf` + `handledId` + `turn`; lee el relieve UNA vez; carga las hazañas UNA vez (con tope) solo si hay alguna; `Promise.allSettled` con `withTimeout(prepareItem(...), PREPARE_TIMEOUT_MS)` por aviso. `prepareItem` no crea URLs de objeto (un resultado tardío no filtra memoria): las crea `prepareBatch` después de que todo se asentó. Los que fallan van a `omit` (log.error + presentado). Si no queda ninguno: `clearPrompt()` y no se muestra nada. Si quedan: `items`, `index = 0`, `hint`, `animate`, `show = true` y después un `markPresented` por aviso mostrado.
  - Textos de semana y mes: solo de `periodNoticeCopy` (fechas de `periodWindowOfRef`); nada de `piece.title`/`subtitle`. `aura` del aviso = `auraOffer` del contexto (o `null`).
  - `omit` pierde su `clearPrompt` (comentario sin esa palabra, para el chequeo con `awk`). `onBatchShare(i)` mínimo: hazaña → `achievementPendingPiece`, período → `pieceStore.open({ key, content, compact: false })`, cierra y navega a `compartir`. La memoria de «a qué aviso volver» es del 14b. `onDismiss` = `show = false` (la tanda entera); `onHide` y el desmontaje sueltan las imágenes.
  - Se borraron las ramas sueltas de imagen y de hazaña del template y el CSS que quedó sin uso (queda `.splash`, `--year`, `__x`). El `.splash` conserva las áreas seguras.
- `BatchItem.shared` se llena con `pieceStore.wasShared(key)` (barato, lo usa el 14b).

## Cuenta contra el tope `shareEventsPerUser` (30 por minuto por alumno)

Eventos que manda la app (verificado en `share-flow.ts`): al MOSTRAR, un `presented` por aviso; al tocar «Compartir», `shared` y, solo si el teléfono dice qué app eligió, `shared_result`. El `presented` del compartido ya se contó al mostrar. Por lo tanto: N avisos mostrados = N `presented` + hasta 2 por cada aviso compartido.

- Ejemplo del milestone (lunes 1 de mes: podio de la semana, podio del mes, un escalón, mes y semana = 5 avisos), compartiendo los 5 en un minuto: 5 + 5×2 = **15 < 30**.
- Peor caso con reintentos de red de cada `presented` (3 intentos): 15 + 10 = 25, todavía < 30. Un 4xx ya no se reintenta (antes un 400 sumaba 3 eventos inútiles).
- El tope se pasa recién con más de 10 avisos compartidos todos dentro del mismo minuto (3N > 30). Si pasa: el servidor responde 429 al evento que sobre; `sendPresented` reintenta el 429 (2 s y 6 s después, ya en otra ventana) y `shared` nunca frena al alumno (`runGesture` atrapa el error, el menú ya se abrió).
- Omitidos: también mandan su `presented` (T-227-35), así que cuentan en N.

## Commits

| Commit | Mensaje |
| --- | --- |
| 8f274b993 | test(227-14): presented sin reintentos inútiles y período cerrado (rojo) |
| c36cfd249 | feat(227-14): presented sin reintentos inútiles y aviso de período cerrado (A11) |
| bb7b88e57 | feat(227-14): la tanda de avisos se muestra al abrir la app (D-05, D-07) |

## Verificaciones

- RED confirmado: 23 tests rojos antes de implementar la tarea 1.
- Tarea 1 (`<automated>`): present-piece, share-flow, share-page-source, share-api, share-page-achievement-source, share-copy = 6 archivos, 105 tests en verde; greps de `isRejectedByServer` y `periodClosedWeek` ok; eslint limpio; `check.sh app` `nuevos 0` (base 8).
- Tarea 2 (`<automated>`): `src/modules/share/__tests__` + `src/stores/__tests__` = 69 archivos, 1780 tests en verde; `<ShareSplashBatch` presente; `void sendPresented(` = 1; `reliefStorage.` = 1; `omit` sin `clearPrompt`; sin medidas de layout, `v-html` ni `console.`; eslint limpio; `check.sh app` `nuevos 0`.
- Vitest completo de la app: 259 archivos pasan, 5690 tests pasan; únicos rojos: `test/level-display.test.ts` (2 tests, admitido).
- Mutaciones (hechas después de commitear, revertidas con `git checkout` de archivos sin cambios propios pendientes, árbol limpio): (a) volver a poner `clearPrompt()` en `omit` hace fallar el test «se omite ... sin bajar la cola»; (b) quitar el corte ante 4xx en `sendPresented` hace fallar los 3 casos «con un 400/403/404 hace un solo intento».

## Supuestos

- `rejected` solo para 400 en `shared` (el plan dice «volvió con 400»); un 403/404 en `shared` no avisa «ya cerró».
- El aviso de período cerrado se pone antes de resolver el `outcome`; si el menú falló o se bajó la imagen, ese aviso pisa al de período cerrado (lo accionable gana).
- El botón atrás del teléfono lo sigue resolviendo `q-dialog` (sin `persistent`), igual que en 223: dispara `@hide` → `onHide`. Como todos quedaron presentados al mostrarse, cerrar por cualquier vía deja todo visto.
- `prepareItem` rechaza con error cualquier `kind` que no sea hazaña, semana o mes (la invitación nunca entra a la tanda: el servidor la descarta); queda omitido y presentado.
- Para el año que falla se baja la cola dentro de `prepareYear` (es el único aviso).

## Desvíos

- Los tests de fuente de `share-splash-source` y `hazana-splash-source` dependían de la estructura de `prepare()` (una función con tres ramas); se reescribieron SOLO los casos que describían esa estructura (una pieza por apertura, ramas de imagen y hazaña sueltas, botones y Aura dibujados en el splash, `omit` con `clearPrompt`). Los casos del año conservan sus afirmaciones; los que miraban el cuerpo de `prepare` pasaron a mirar `prepareYear` (mismo contenido). El caso «los botones y la ficha de Aura» ahora afirma que viven en `SplashFooter`.
- Existentes de `share-flow.test.ts` que comparaban `toEqual({ outcome, auraAwarded })` se completaron con `rejected: false` (4 líneas).
- Los números de tests del plan no se usaron: se partió de la corrida real.

## Stubs / Threat flags

Ninguno. `onBatchShare` es mínimo a propósito (el 14b agrega la vuelta, D-08). Mitigaciones: T-227-34 (un `presented` por aviso, sin reintento ante 4xx salvo 429, cuenta arriba), T-227-35 (omitidos también presentados, cola intacta mientras quedan avisos), T-227-31 (sin medidas de layout, test de fuente), T-227-30 (desmontaje con `clearPrompt` si `isSharePiece`).

## Self-Check: PASSED

Los 3 commits verificados con `git log`; archivos modificados presentes.
