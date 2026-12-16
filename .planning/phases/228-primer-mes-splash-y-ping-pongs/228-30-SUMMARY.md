---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 30
requirements: [REQ-11]
subsystem: aura-camino
completed: 2026-12-16
---

# Phase 228 Plan 30: Aura del camino nuevo, +1 por ping pong y +5 por los siete

Plan extra pedido por Franco el 16-12 (sin PLAN.md: el pedido es el plan). Reemplaza los montos de P-09, T-08 y T-09 (+5 con el I y +20 con los siete) por **+1 al terminar cada ping pong (una sola vez cada uno) y +5 al completar los siete** (total 12). La moneda del cierre muestra lo que el servidor acreditó de verdad en ese pedido. Los caminos viejos no cambiaron.

## Commits

- `49a084c5c` feat(228-30): Aura del camino nuevo: +1 por ping pong y +5 por los siete (API)
- `e48b7adb1` test(228-30): montos nuevos del Aura del camino y casos de candados (API)
- `9c5298988` feat(228-30): la moneda del cierre muestra el Aura que el servidor acreditó de verdad (app)
- `f57590724` test(228-30): moneda del cierre con 1, 6, 0 y monto desconocido; excepción acotada contra los sketches
- docs(228-30): CONTEXT, recorridos y este resumen

## Qué se hizo

**API**
- `aura/amounts.ts`: `caminoStep: 1` y `caminoCompleto: 5`. `onboarding: 5` y `comienzo: 20` no se tocaron.
- `camino/aura.ts`: `awardCaminoPingPongInTransaction` (+1 por paso) y `awardCaminoStepAura` (paso + 5 si completa los siete: devuelve 1, o 6 en el que completa, o 0 si ya estaba cobrado). Candados:
  - Ping pong I: la misma fila que el cuestionario viejo (`onboarding_completion` / `primer_paso` / userId, con la búsqueda previa de cualquier `onboarding_completion`). Solo cambia el monto del lado nuevo: `awardPrimerPasoInTransaction` (que usa el cuestionario viejo, sin tocar) sigue pagando 5 por una función interna compartida.
  - Ping pongs II a VII: fila `comienzo` / `camino_paso` / número de paso. El UNIQUE `unique_user_source_ref` (usuario, fuente, referencia, id) deja una sola fila por alumno y paso, también con dos pedidos a la vez.
  - +5 de los siete: la misma fila que El comienzo viejo (`comienzo` / `comienzo` / userId): con el +20 viejo ya cobrado el último devuelve 1.
- **Migración: NO hizo falta.** Ningún valor nuevo de ningún ENUM: se usaron referencias distintas por paso dentro de `comienzo`, que ya existe, y el UNIQUE lo permite.
- `camino/service.ts`: `aura: { firstStep: 1, complete: 5 }` en el estado (montos nominales; lo acreditado de verdad es `auraAwarded`, que ya devolvía la suma real de ese pedido: verificado con 0, 1 y 6).
- `aura/movement-labels.ts` (etiquetas del historial) [BORRADOR]: «Completaste el paso IV de Tu camino» (II a VII, número romano), «Completaste un paso de Tu camino» (paso fuera de rango), «Completaste Tu camino» (el +5, se distingue del +20 de El comienzo viejo por su `description`). El +1 del I sigue leyéndose «Completaste tu primer paso» (T-22).

**App**
- `camino-content.ts`: `CaminoCoin` pasa a `{ symbol, label }` (sin monto) y los siete cierres llevan moneda (`CAMINO_COIN`). El «+5» del 063 y el «+20» del 069 ya no mandan.
- `player.ts`: `caminoCloseCoin(screen, awarded)`: entero > 0 → «+N»; 0, null, undefined, negativo, no entero o NaN → moneda sin monto; pantalla que no es cierre, o cierre sin moneda (El método) → null.
- `useCaminoStore`: `completeStepAwarded(step, body)` devuelve el `auraAwarded` de ESA respuesta (null si falló, tardó más de 8 s, cambió la cuenta o el campo no es un entero válido). No lee `state`, que cualquier otra escritura (el aviso del splash) pisa.
- `player-session.ts`: `enterScreen` llama a `completeStepAwarded` sin esperar y avisa con `onAwarded(n)` solo con un número válido y solo si el alumno no salió. Una excepción síncrona del store sigue siendo F4.
- `CaminoPlayerPage.vue` + `CaminoScreenView.vue`: la página guarda `liveAwarded` (arranca en null) y se lo pasa a la vista; la vista dibuja la cifra solo si hay monto.
- Ruta de desarrollo: `?a=N` fija el monto (sin `?a=`, el nominal: +1, +6 en el VII). Solo para capturas.
- `constants/aura-amounts.ts`: espejo `caminoStep: 1`, `caminoCompleto: 5` (solo lo lee la ruta de desarrollo); `aura-amounts-sync.test.ts` (API) los vigila.
- `CaminoCard.vue`: solo un comentario. La etiqueta de la tarjeta de Mi Templo sale de `state.aura.complete`, así que ahora dice «+5» (antes «+20»).

## Cómo quedó la moneda con red lenta

El cierre se dibuja al instante, con el espacio de la moneda reservado (148 px, invisible: `opacity: 0`, `aria-hidden`), así que NO hay saltos de layout. El alumno ve un cierre sin moneda y puede tocar «Reservá tu clase» / «Entrar a la app» sin esperar. Si la respuesta llega mientras sigue en el cierre, la moneda aparece con un fundido de 0,35 s con el monto real. Si la respuesta tarda más de 8 s, falla, trae un valor raro o el alumno ya salió, no aparece nunca. Con 0 (ya cobrado) el lugar queda en blanco. Nada de esto frena ni traba el cierre (sigue fallando abierto).

## Tests (resultados reales, primer plano)

**API (de a un archivo)**: `tsc --noEmit -p .` 0 errores · `lint-tenant` DISCREPANCIAS: 0 · `camino-aura` 18/18 (antes 13) · `camino-service` 29/29 · `camino-routes` 19/19 · `camino-catalog` 7/7 · `camino-crons` 3/3 · `camino-prompt` 20/20 · `primer-mes-diaria` 16/16 · `aura-movement-labels` 28/28 (antes 25) · `aura-amounts-sync` 4/4 · `onboarding` 24/24 · `comienzo-service` 30/30 · `entrada/contrato-app-vieja` 25/25 · `entrada/puertas-de-entrada` 24/24. `git diff` de `test/entrada`, `test/onboarding` y `test/comienzo`: vacío.

**Contrato de la app vieja y caminos viejos**: sin una afirmación tocada. El cuestionario viejo sigue en +5 (`contrato-app-vieja`: `auraAwarded` 5 la primera vez y 0 la segunda; `onboarding.test.ts`; casos b y j de `camino-aura`), y El comienzo viejo en +20 (`comienzo-service.test.ts`; caso q de `camino-aura` afirma `AURA_AMOUNTS.onboarding` 5 y `comienzo` 20).

**App**: suite entera 306 archivos, 7237 de 7237 (antes 7182) · `puertas-de-entrada`, `-arranque`, `-deep-link` y `router-guard` pasan SIN tocar (`git diff` vacío) · `eslint -c ./eslint.config.js` sobre lo tocado: 0 · `prettier --check`: limpio · `typecheck-app.sh`: 9 errores, 0 nuevos contra la base (la primera corrida dio 1 nuevo por un `Promise<boolean>` que mi renombre cambió de más en un mock de `skipStep`; corregido).

**Casos nuevos de la API**: cada uno de los siete da +1 una vez; repetir da 0 (con los siete hechos el servidor responde 404, como ya hacía); saltear da 0 y completar después da +1; los siete en tres órdenes distintos: 1,1,1,1,1,1,6 y saldo +12; con el +20 viejo ya cobrado el último devuelve 1; con el +5 del cuestionario viejo el I devuelve 0; con el +1 del I el cuestionario viejo devuelve 0; fila vieja sin referencia bloquea el I; dos pedidos a la vez del I, de pasos II/V/VII y del último (saldo +1 y +1+5); carrera cruzada I contra cuestionario; sin gamificación 0; alumno de otro gimnasio: 404 y sin filas, y las filas del gimnasio 1 llevan su tenant.

**Casos nuevos de la app**: máquina (1, 6, 0, desconocido en 6 variantes, El método, no-cierre, contenido sin monto), controlador (1, 6, 0, null, rechaza, tarda, sale antes, `onAwarded` que lanza, desarrollo y El método), store (0/1/6, sin cuerpo, 6 fallas, 5 formas inesperadas, 5 valores inválidos de `auraAwarded`, tope de 8 s, otra escritura que pisa `state`, `reset()`), vista y página (fuente), `?a=` y monto nominal de desarrollo.

## Mutaciones (de a una, revertidas con `git checkout`; árbol limpio)

API (6): paso II a VII con `referenceId: userId` (7 casos caen) · +5 con `AURA_AMOUNTS.comienzo` (3) · sin la búsqueda previa del I (1: fila vieja sin referencia) · `total =` en vez de `total +=` (3) · sin `gamificationOn` (1) · número romano corrido (2). No se muta la absorción del duplicado: sigue siendo el hueco de 228-06 (las carreras no llegan a provocar la clave duplicada en este MySQL; el UNIQUE igual deja una fila).
App (11): `>= 0` (1) · siempre «+1» (2) · El método con moneda (2) · el store sin validar entero (2) · `onAwarded` después de salir (1) · `onAwarded(0)` en vez de callar con null (1) · título de un cierre distinto (1, la excepción NO tapa nada más que la moneda) · símbolo de la moneda distinto (cae el caso del VII y los siete cierres) · moneda en una bienvenida (1) · «final» sin los siete romanos (2) · vista sin `coin--hidden` (1).

## Capturas del reproductor (51 pantallas, motor B)

- **44 «igual» sin cambios** y los 7 cierres cambiados **por pedido de Franco el 16-12** (no son falla): 5 los marca la métrica como «distinta» (064/06 11,05 %, 065/07 11,24 %, 066/07 11,50 %, 067/07 11,74 %, 068/06 12,60 %: aparece la moneda donde el sketch no la tiene) y 2 quedan «igual» por tolerancia aunque cambió el monto (063/07 0,32 %: «+5» ahora «+1»; 069/07 0,64 %: «+20» ahora «+6»). Resultado literal de la corrida: IGUAL 46, REVISAR 0, DISTINTA 5, FALTAN 0. Otras diferencias: ninguna (la zona segura por variables CSS de 228-27 no movió nada).
- Las 7 nuevas están en `.docs/capturas-228/aura-cierres/` (con «+1»; la del VII con «+6»). Miré con Read las de 063 y 069 y la de 064 en lado a lado: la moneda se lee bien, el resto del cierre queda igual (el bloque centrado sube lo que mide la moneda, como ya pasaba en el VII del sketch).
- No se capturó el estado «sin monto» (espacio reservado, invisible): lo cubren los tests de fuente y de la máquina.
- Primera y única corrida de `capturas.cjs` + `comparar.cjs` (de 3 intentos permitidos).

## Recorridos

`puertas.cjs --escenario=encendida --only=N`: **15 de 15 variantes OK** (splash completo y saltear llegan a Mi Templo, recarga a mitad, shown 500, deep link, magic link, segunda entrada). Sin `chrome.exe` del perfil, servidores ni páginas auxiliares dejados (`git status` y procesos revisados). Cambié solo el título de N01c (decía «+5 de Aura»).

## Decisiones tomadas

- Se reutilizó `source_type = 'comienzo'` con `reference_type = 'camino_paso'` para los pasos II a VII; el I conserva la fila del cuestionario viejo para no soltar el candado entre caminos.
- Etiqueta de la tarjeta de Mi Templo: se dejó `state.aura.complete` («+5», el premio de completar los siete), con el mismo significado que tenía el «+20». No dice «+12 en total». Si Franco prefiere el total, es cambiar el dato del servidor.
- Un gimnasio sin `templo-gamification` ve el espacio de la moneda en blanco (antes veía un monto falso): el servidor devuelve 0 y no se acredita nada.
- Los textos del reproductor y de los sketches no se tocaron: solo `coin`, con la excepción comentada en `camino-content-vs-sketch.test.ts` («decisión de Franco del 16-12»).
- El pie de los commits usa la atribución del entorno (Claude Sonnet 5.5), como los planes anteriores.

## Desvíos

- Cambié afirmaciones de tests propios de la fase (no de caracterización): los mocks de `player-session.test.ts` (`completeStep` pasó a `completeStepAwarded`), los `toEqual` de `parseCaminoDevQuery` (campo nuevo `awarded: null`), y los fixtures de `camino-card-view.test.ts` y `camino-store.test.ts` (5 y 20 pasan a 1 y 5; el caso «+20» de la tarjeta pasa a «+5»).
- `camino-content-vs-sketch.test.ts` y `sketch-html.ts`: `ParsedCoin` (con monto, como el HTML) separado de `CaminoCoin` (sin monto, como el contenido).
- Prettier tocó dos archivos ajenos al correr sobre carpetas enteras; los revertí antes de commitear.
- La mutación del +5 con el monto viejo terminó en `Terminated` (sin resultado) las dos primeras veces con `timeout` de 175 y 190 s; con `timeout 590` corrió y cayeron 3 casos. Causa no investigada (parece demora de MySQL, no del código).

## Textos [BORRADOR] nuevos

- «Completaste el paso II de Tu camino» (hasta VII) y «Completaste un paso de Tu camino» (historial de Aura).
- «Completaste Tu camino» (historial, el +5 de los siete).
- Sin textos nuevos en el reproductor ni en la tarjeta.

## Para Franco

- Nada bloquea. UAT: completar un ping pong en el teléfono y ver «+1» en el cierre y en el historial de Aura; completar el último y ver «+6»; probar con red lenta.
- En el deploy: la app de las tiendas no se ve afectada (cuestionario +5, El comienzo +20). Alumnos que ya hayan completado pasos del camino nuevo en staging con los montos viejos conservan sus filas.

## Self-Check: PASSED

Commits `49a084c5c`, `e48b7adb1`, `9c5298988`, `f57590724` presentes en `feat/primer-mes`; `.docs/capturas-228/aura-cierres/` con 7 PNG.
