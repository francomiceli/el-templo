---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 12
requirements: [REQ-02, REQ-22]
completed: 2026-12-16
---

# Phase 228 Plan 12: Máquina pura del reproductor

`el-templo-app/src/modules/camino/player.ts` tiene la lógica del reproductor sin Vue, sin red y sin reloj: qué pantallas se ven en cada modo, qué pasa al tocar una opción, cuándo se puede avanzar y qué cuerpo se manda al completar. Solo app; sin API, sin migraciones, sin dependencias nuevas.

## Qué se hizo

1. `__tests__/player.test.ts` (paso rojo): 85 casos con el contenido real de los siete capítulos; ningún texto copiado (las respuestas salen de `screen.correct` y `screen.options`).
2. `player.ts`: `CaminoPlayerMode`, `caminoScreensFor`, `CaminoPlayerState`, `startCaminoPlayer`, `answerCaminoScreen`, `advanceCaminoPlayer`, `caminoCompleteBody`, más `caminoCanAdvance`, `caminoTapAdvances`, `caminoSkipAvailable` y el tipo `CaminoCompleteBody`.
3. `camino-content.ts`: `METODO_COPY = { cierrePrimary: 'Volver a El método' }` [BORRADOR] (A13). Es el único cambio al archivo; no toca ninguna otra constante.

Reglas de la máquina: en `metodo` se quitan pregunta, objetivo y dolor (31 pantallas: 4, 4, 4, 5, 5, 4, 5), `skip` queda en false y el cierre va con `METODO_COPY.cierrePrimary`, sin segundo botón, sin moneda y sin el párrafo que termina en «se abre con tu próxima clase.» (A14). En los otros tres modos las pantallas son las del contenido. Una pregunta se responde una sola vez (P-11). Objetivo y dolor admiten cambiar de opción. `caminoCompleteBody` solo devuelve `goal` en el capítulo I y `painPoint` en el III, y solo si la clave está entre las opciones de la pantalla.

## Commits

- `52293f7ee` test(228-12): tests rojos del reproductor
- `a3076c4f6` feat(228-12): máquina pura del reproductor

## Tests (resultados reales)

- Paso rojo: `vitest run src/modules/camino/__tests__/player.test.ts` falla con «Cannot find module '../player'» (1 archivo fallado, 0 tests corridos).
- Paso verde: mismo archivo, 85 pasados, 0 fallados.
- `vitest run src/modules/camino test/camino`: 2 archivos, 227 pasados (85 del reproductor y 142 de `camino-content-vs-sketch`, sin tocar).
- `vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts`: 3 archivos, 82 pasados, archivos sin tocar.
- `vitest run` (suite entera de la app): 278 archivos, 6321 pasados, 0 fallados.
- `typecheck-app.sh`: `9 errores, 0 nuevos contra la base`.
- `eslint -c ./eslint.config.js src/modules/camino`: sale 0. `prettier --check src/modules/camino`: limpio.
- `grep -c "any\b\|console\." player.ts`: 0.
- API y admin: no corridos (el plan no los toca).

## Test de «siempre hay salida»

Recorre los 7 capítulos por los 4 modos y por 3 estados (vacío, todo respondido bien, todo respondido mal) y exige que cada pantalla tenga al menos una salida: «Saltear», el botón de avanzar habilitado o el toque para avanzar. Además: toda pantalla que bloquea el avance ofrece «Saltear» en los modos con preguntas; en `metodo` ninguna bloquea; avanzando sin responder nada se llega a `'fin'` en exactamente `total` pasos en los 4 modos; todos los modos terminan en un cierre.

## Mutaciones (una por vez, sin commitear, cada una revertida)

| # | Cambio en `player.ts` | Resultado |
|---|---|---|
| 1 | `screen.ok` por `screen.bad` en la respuesta correcta | 1 falla |
| 2 | quitar `'dolor'` del filtro de `metodo` | 6 fallas |
| 3 | dejar `coin` del cierre en `metodo` | 1 falla |
| 4 | desactivar el chequeo de «ya respondida» (sin reintento) | 2 fallas |
| 5 | `caminoSkipAvailable` sin la condición `metodo` | 1 falla |
| 6 | `index + 1 >= total` por `> total` | 7 fallas |
| 7 | `step === 3` por `step >= 2` | sobrevivió (84/84) |
| 8 | no quitar la línea «se abre con tu próxima clase.» | 2 fallas |
| 9 | `caminoCanAdvance` sin `dolor` | 4 fallas |
| 10 | `caminoTapAdvances` sin `apertura` | 1 falla |

La 7 sobrevivía porque el único capítulo con pantalla de dolor es el III. Se agregó el caso «el número de capítulo manda» (mismo contenido con `step` cambiado) y se repitieron `step >= 2` y `step <= 2` (para el objetivo): cada una da 1 falla. Los tests de tipos que se ajustaron después del commit rojo no cambiaron afirmaciones.

## Desvíos del plan

- Nombres del código: en el cierre se usa `romans`, `romanStates`, `coin`, `primary`, `secondary`, `paragraphs`, tal como están en `CaminoScreen`; no hubo diferencias con el plan en esta parte. El tipo `CaminoCompleteBody` se agregó como export (el plan solo lo daba como tipo en línea).
- El capítulo I no tiene pantalla `bienvenida` (abre con `apertura`): los tests de `bienvenida` usan el capítulo II.
- Después del commit rojo se corrigieron los tests (pantalla `bienvenida` del capítulo I que no existe, tipo `ScreenOf` porque `Extract` da `never` para `cierre`, que comparte forma con `bienvenida`); entraron en el commit de implementación.

## Decisiones tomadas

- Un capítulo con una sola pantalla en `advanceCaminoPlayer` termina de una; un índice mayor al total también devuelve `'fin'` (nunca fuera de rango).
- Si una pregunta ya respondida recibe otra opción, `correct` es el resultado de la primera respuesta.
- «Salida» en el test = `caminoSkipAvailable || caminoCanAdvance || caminoTapAdvances`; el cierre sale por su botón primario.

## Textos [BORRADOR]

- `METODO_COPY.cierrePrimary`: «Volver a El método» (botón del cierre en modo `metodo`). No sale de un HTML aprobado; Franco debe confirmarlo o cambiarlo.

## Queda para Franco / siguientes planes

- 228-13 puede usar `caminoCanAdvance`, `caminoTapAdvances` y `caminoSkipAvailable` sin meter reglas en el `.vue`.
- La moneda del cierre (`+5`, `+20`) sigue siendo texto del contenido; el reproductor debería preferir el monto que mande el servidor si lo hay (ver SUMMARY 228-11).

## Self-Check: PASSED

- `player.ts`, `__tests__/player.test.ts` existen; `METODO_COPY` aparece una vez en `camino-content.ts`.
- Commits `52293f7ee` y `a3076c4f6` presentes en `feat/primer-mes`.
