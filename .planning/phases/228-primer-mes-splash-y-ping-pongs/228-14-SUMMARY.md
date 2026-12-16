---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 14
requirements: [REQ-16]
completed: 2026-12-16
---

# Phase 228 Plan 14: Capturas del reproductor contra las aprobadas

Las 51 capturas aprobadas de los sketches 063 a 069 (47 pantallas y sus estados) se sacaron de la app real (`/dev/camino/:step`, 390x844, escala 1) y se compararon píxel a píxel: **51 igual, 0 revisar, 0 distinta, 0 no corrida** (peor caso 0,31 %, contra 2,5 % de tolerancia). Para llegar ahí hicieron falta tres ajustes de CSS (ver más abajo): antes de ellos el resultado medido era 50 igual y 1 revisar (3,83 %), y a ojo había dos diferencias visibles que la métrica no castigaba.

## Motor y método

- Motor B (Chrome de Windows sin ventana), el único que anda (`228-NAVEGADOR.md`). A y A2 siguen sin andar (no hay Chrome en WSL). No se instaló nada.
- **Por qué el guion de 228-02 «no devolvía el resultado»:** el servidor de la API simulada y el `execFileSync` que lanza Chrome vivían en el mismo proceso de Node. `execFileSync` congela el bucle de eventos: el servidor no respondía, la app nunca recibía `/auth/me` y la imagen de espera (`__lento`) quedaba colgada. Este plan lanza Chrome con `execFile` asíncrono y devuelve el resultado con un POST a la API simulada (sin `--dump-dom`). Eso destraba también `puertas.cjs` (228-02) con un cambio parecido; no se tocó acá (queda para el orquestador, ver «Para Franco»).
- Sesión de `camino-dev`: token de mentira en `localStorage` desde una página auxiliar temporal (`el-templo-app/public/__capturas-228.html`, borrada en el `finally`, nunca commiteada) y `/auth/me` simulado con `onboardingCompleted: true`. No se tocó el guard, ni `authAgnosticRoutes`, ni ninguna base.
- Las pantallas se sacan en grillas de hasta 7 iframes de 390x844 en UN PNG de Chrome (ventana de 1170 x 1688 o 2532), que se recorta. Cada iframe espera fuentes, imágenes de fondo, `<img>` y 2 rAF (tope 10 s; ninguna llegó al tope). `.ring` sin animación.
- Un lote de 6 o 7 pantallas tarda unos 45 s (incluye arrancar y apagar `quasar dev`).

## Qué se hizo

1. **Scripts** (`recorridos/`): `capturas-mapa.cjs` (los 51 pares con su URL; `06-objetivo` y `06-que-no-te-funciono` se fijaron mirando los PNG: ambas con una opción marcada, `r=bien`), `capturas.cjs` (captura, `OK-apagado` al final, `NO-CORRIDO` con código 3 si no hay Chrome), `comparar.cjs` (métrica fija: umbral 24 por canal, 2,5 % / 6 %, % por franja de 1/8, lámina `-lado-a-lado.png` y `resumen.tsv`), `png.cjs` (lectura y escritura de PNG con `node:zlib`) y la sección nueva del `README.md`.
2. **Tres ajustes de estilo** en los componentes (sin tocar textos, lógica, `camino-content.ts` ni `player.ts`):
   - `.q-title`: `letter-spacing: normal`. Quasar le pone `letter-spacing` a los `h2` y el sketch no usa Quasar: todos los títulos de lámina y de pregunta salían ~2 % más angostos y en 066/02 el título cortaba una palabra antes (`...parte de una / ruta` en vez de `...parte de / una ruta`).
   - Último cierre (VII): `.final .coin + .frame-line` con `margin-top: 24px`. El selector común `.close-wrap .coin + .frame-line` (30 px) ganaba por especificidad al `.final .frame-line` (24 px) y todo el cierre quedaba 5 px más alto (era el único «revisar», 3,83 %, ahora 0,00 %).
   - `CaminoRich.vue` `.mi`: `margin: 0 1.5px` + `vertical-align: middle`. En el sketch el ícono de «Tocá el ? de cada bloque» es un ítem del flex del paso (gap de 10 px menos 4 px de margen negativo = 6 px de aire); en la app el texto va en línea y el ícono quedaba pegado a las palabras. Lo midió la métrica solo a medias: lo vi en la lámina.
3. Se agregaron 3 casos de fuente a `camino-screens-source.test.ts` que fijan los tres ajustes (mutación: sacar el `letter-spacing` y poner 30 px, 2 casos en rojo; el del ícono no se mutó).

## Commits

- `ef788b5a0` test(228-14): scripts de captura y comparación del reproductor
- `3fe0bd134` fix(228-14): estilos del reproductor contra las capturas aprobadas

(Los commits llevan `Co-Authored-By: Claude Sonnet 5.5`, el modelo que corrió el plan; `228-EJECUTORES.md` pide `Fable 5.2`, que no es quien los escribió.)

## Cómo se miró (regla «mirar antes de mostrar»)

- Con la herramienta Read abrí 12 láminas completas (aprobada | app | diferencias): 063/01c, 063/03, 064/03 (antes y después del ajuste), 066/02 (antes), 066/04, 068/03, 065/03, 067/04, 069/04, 069/07 (antes y después), 063/07; al menos una por capítulo.
- Además miré, por sketch, una hoja con los 51 mapas de diferencias (siete hojas, después de los ajustes): sin texto ni figura en magenta salvo los anillos de 1 px de abajo. No abrí una por una las otras láminas.
- La métrica sola no alcanzaba: con la tolerancia fija un título 2 % más angosto o un ícono pegado daban «igual». Los dos se vieron en la lámina y se arreglaron.

## Los 51 pares (después de los ajustes; % de píxeles que difieren)

| Par | % | Veredicto | Qué se ve distinto |
|---|---|---|---|
| 063/01a-apertura-primera-linea | 0,00 | igual | nada a la vista |
| 063/01b-apertura-segunda-linea | 0,00 | igual | nada a la vista |
| 063/01c-apertura-final | 0,00 | igual | nada a la vista |
| 063/02-reservas | 0,01 | igual | nada a la vista |
| 063/03-qr | 0,21 | igual | anillo de «Marcar asistencia» y de Mi Templo a 1 px (pulso quieto contra el instante del sketch) |
| 063/04a-pregunta-1-sin-responder | 0,00 | igual | nada a la vista |
| 063/04b-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 063/04c-pregunta-1-mal | 0,00 | igual | nada a la vista |
| 063/05-pregunta-2-bien | 0,00 | igual | nada a la vista |
| 063/06-objetivo | 0,00 | igual | nada a la vista |
| 063/07-cierre | 0,00 | igual | nada a la vista |
| 064/01-bienvenida | 0,00 | igual | nada a la vista |
| 064/02-bloques | 0,00 | igual | nada a la vista |
| 064/03-el-porque | 0,10 | igual | ícono ? del paso y anillo del ? de la tarjeta a 1-2 px |
| 064/04-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 064/05-pregunta-2-mal | 0,00 | igual | nada a la vista |
| 064/06-cierre | 0,00 | igual | nada a la vista |
| 065/01-bienvenida | 0,00 | igual | nada a la vista |
| 065/02-tipos-de-dia | 0,00 | igual | nada a la vista |
| 065/03-ninguna-semana-es-igual | 0,09 | igual | barras de la figura con el borde superior/inferior a 1 px |
| 065/04-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 065/05-pregunta-2-mal | 0,00 | igual | nada a la vista |
| 065/06-que-no-te-funciono | 0,00 | igual | nada a la vista |
| 065/07-cierre | 0,00 | igual | nada a la vista |
| 066/01-bienvenida | 0,00 | igual | nada a la vista |
| 066/02-la-ruta | 0,15 | igual | base de los escalones a 1 px |
| 066/03-tu-version | 0,00 | igual | nada a la vista |
| 066/04-registro-del-dia | 0,31 | igual | anillo del recorte de la tarjeta y de Mi Templo a 1 px |
| 066/05-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 066/06-pregunta-2-mal | 0,00 | igual | nada a la vista |
| 066/07-cierre | 0,00 | igual | nada a la vista |
| 067/01-bienvenida | 0,00 | igual | nada a la vista |
| 067/02-cada-bloque-tiene-su-regla | 0,00 | igual | nada a la vista |
| 067/03-los-que-mas-vas-a-ver | 0,00 | igual | nada a la vista |
| 067/04-rapido-pero-bien-hecho | 0,12 | igual | anillo de «I Go, You Go» y de Entrenar a 1 px |
| 067/05-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 067/06-pregunta-2-mal | 0,00 | igual | nada a la vista |
| 067/07-cierre | 0,00 | igual | nada a la vista |
| 068/01-bienvenida | 0,00 | igual | nada a la vista |
| 068/02-en-cada-clase | 0,05 | igual | anillo de Entrenar a 1 px |
| 068/03-tus-musculos | 0,08 | igual | anillos de Oráculo y Explorar a 1 px |
| 068/04-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 068/05-pregunta-2-mal | 0,00 | igual | nada a la vista |
| 068/06-cierre | 0,00 | igual | nada a la vista |
| 069/01-bienvenida | 0,00 | igual | nada a la vista |
| 069/02-como-se-suma | 0,00 | igual | nada a la vista |
| 069/03-el-agora | 0,00 | igual | nada a la vista |
| 069/04-regalar-aura | 0,00 | igual | nada a la vista |
| 069/05-pregunta-1-bien | 0,00 | igual | nada a la vista |
| 069/06-pregunta-2-bien | 0,00 | igual | nada a la vista |
| 069/07-cierre | 0,00 | igual | nada a la vista |

Antes de los ajustes (primera corrida completa): 50 igual, 1 revisar (069/07-cierre, 3,83 %), 0 distinta; pero 064/03 (ícono sin aire) y 066/02 (título cortado distinto) tenían diferencias visibles bajo la tolerancia, y casi todas las pantallas con tarjeta mostraban el título en magenta (0,4 % a 1,2 %).

## Tests y chequeos (resultados reales)

- `vitest run src/modules/camino test/camino test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts` (final): 7 archivos, 382 pasados, 0 fallados (P 44, R 23, D 15 sin tocar).
- `vitest run src/modules/camino/__tests__/camino-screens-source.test.ts` (ajustes): 18 pasados (15 + 3 nuevos).
- `typecheck-app.sh`: `9 errores, 0 nuevos contra la base`.
- `prettier --check src/modules/camino`: limpio. `eslint -c ./eslint.config.js src/modules/camino`: sale 0, sin avisos.
- `node --check` de los cuatro `.cjs`: bien. Mapa de 51 pares contra los PNG aprobados: bien.
- Suite entera de la app: no corrida (solo se tocaron estilos del módulo camino y un test del módulo).
- API y admin: no tocados.

## Desvíos del plan

- **Métrica en Node, no en `<canvas>`.** El plan pedía la comparación dentro del navegador; con el motor B no hay forma fiable de devolver datos desde la página, y un decodificador de PNG de 120 líneas sobre `node:zlib` da la misma cuenta sin depender de Chrome. Se agregó `recorridos/png.cjs` (no estaba en la lista de archivos). La lámina lleva una banda de color (verde, ámbar, rojo) en lugar de texto con el %; los números están en `resumen.tsv`.
- **Captura en grilla de iframes de 390 px** (un PNG de Chrome por lote) en vez de una URL por captura: 7 corridas en lugar de 51 y mismo viewport por iframe.
- Se usó `--timeout` y `--force-device-scale-factor=1` en el lanzador de Chrome (el de `browser.cjs` no los trae, ni se tocó).
- Intentos: el primero falló por el bug del proceso único descrito arriba (2 corridas de diagnóstico); desde el cambio a `execFile` asíncrono todo salió a la primera. Dentro del tope de 3.
- Ajustes: 1 ronda (el plan permite 2).

## Decisiones tomadas

- Los pulsos del anillo (`.ring`) quedan quietos, igual que el plan; las diferencias de 1 px en los anillos son eso y se aceptan.
- El texto del veredicto se calcula con la regla del plan sin variarla; no se retocó ninguna imagen aprobada ni la tolerancia.

## Known Stubs

Ninguno.

## Para Franco

- Nada pendiente de las pantallas: las 51 capturas coinciden con las aprobadas (diferencias de 1 px en anillos). Las láminas están en `.docs/capturas-228/camino/<sketch>/` (fuera del repo) si quiere mirarlas.
- Para el orquestador: la lección del motor B (no mezclar servidor y `execFileSync` en el mismo proceso) explica el «sin resultado» de `puertas.cjs` en 228-02. Si quiere recorrer las 13 puertas, hay que pasar `correrChromeSinVentana` a `execFile` asíncrono y devolver el resultado con un POST (como `capturas.cjs`). No lo toqué porque no era de este plan.

## Self-Check: PASSED

- Commits `ef788b5a0` y `3fe0bd134` en `feat/primer-mes`; los 5 archivos de `recorridos/` y los 3 del módulo camino existen; `resumen.tsv` tiene 51 filas; `capturas.log` termina en `OK-apagado`; sin servidores en 9228/9229, sin `chrome.exe` del perfil, sin `__capturas-228.html` en `public/`.
