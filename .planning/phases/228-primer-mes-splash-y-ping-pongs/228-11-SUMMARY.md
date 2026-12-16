---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 11
requirements: [REQ-15]
completed: 2026-12-16
---

# Phase 228 Plan 11: Contenido de Tu camino, capítulos IV a VII

`camino-content.ts` ya tiene los siete capítulos de Tu camino (47 pantallas: 7, 6, 7, 7, 7, 6, 7), copiados de los HTML aprobados 066 a 069 y atados a ellos por el test. El parser propio del plan 228-10 lee ahora las 8 figuras de los sketches. Solo app; sin API, sin migraciones, sin dependencias nuevas.

## Qué se hizo

1. `test/camino/sketch-html.ts`: extractores para `.stairs` (+ `.stairs-ends`), `.rules`, `.flist`, `.earn` y `.gift`, con el mismo marcado `consumed` y los mismos helpers de 228-10 (se agregó un helper chico `need` que devuelve un descendiente obligatorio o lanza con el número de pantalla). Se sacó la lista «figura sin parser». Lanza si: `.stairs-ends` no tiene exactamente 2 `span` o falta, un escalón `.on` no tiene `data-l` (o tiene `data-l` sin `.on`), una figura queda vacía, un `.gift` tiene un hijo que no es `div`, un `.rule-i` no tiene `.mi`. Una clase de figura inventada sigue fallando por «texto sin mapear». No se aflojó ninguna afirmación de 228-10.
2. `src/modules/camino/camino-content.ts`: `CAPITULO_IV` a `CAPITULO_VII` y `CAMINO_CHAPTERS` con los siete. Los montos de Aura que se muestran (figura `aura`, figura `regalo` y el aviso de la pregunta 2 del VII) se arman con `AURA_AMOUNTS_UI` (`attendance`, `training`, `giftMember`, `giftGiver`), no con números sueltos.
3. `test/camino/camino-content-vs-sketch.test.ts`: casos nuevos del parser (extracción de las 5 figuras con su `figureAt`, errores, figuras vacías, figura inventada); el caso de capítulos pasa a 1..7 con títulos, `sketch` en orden 063..069, conteos `[7, 6, 7, 7, 7, 6, 7]` y total 47; `EXPECTED_KINDS` suma 066 a 069; `caminoChapter` (4 y 7 existen; 0, 8 y 2.5 dan null); montos contra `AURA_AMOUNTS_UI`; cierre del VII (siete `done`, ninguno `done-now`, moneda `+20 ✦ AURA`, «Ir al Ágora»); carpeta `src/assets/camino/` con exactamente las 8 capturas usadas (`readdirSync`). Las comparaciones pantalla por pantalla, `TOTAL`, feedback, kickers, imágenes byte a byte, sin HTML ni enlaces y marcas solo en párrafos y pasos valen ahora para los 7 capítulos (`describe.each` ya existente).
4. 4 capturas copiadas a `src/assets/camino/` con `cp` (`registro-del-dia`, `entrenar-cuerpo`, `oraculo-musculos`, `agora-corta`), `cmp` byte a byte contra el sketch correspondiente: iguales.

## Commits

- `504bd63d0` feat(228-11): el parser de los sketches lee escalones, reglas, lista, Aura y regalo
- `c22eb9d9f` feat(228-11): capítulos IV a VII de Tu camino copiados de los sketches 066-069

## Tests (resultados reales)

- Tras la tarea 1: `vitest run test/camino/camino-content-vs-sketch.test.ts`: 84 pasados, 0 fallados (los 80 de 228-10 más 4 del parser; los 20 de pantalla de I a III siguen verdes).
- Tras la tarea 2: mismo archivo: 142 pasados, 0 fallados (47 casos de pantalla `${sketch} pantalla ${n}`, uno por cada pantalla de los 7 capítulos).
- `vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts`: 3 archivos, 82 pasados (44 + 23 + 15), archivos sin tocar.
- `vitest run` (suite entera de la app): 277 archivos, 6236 pasados, 0 fallados.
- `typecheck-app.sh`: `9 errores, 0 nuevos contra la base`, sale 0.
- `eslint -c ./eslint.config.js src/modules/camino src/types/camino.ts test/camino`: sale 0, sin avisos. `prettier --check`: limpio.
- API y admin: no corridos (el plan no los toca; A y C no corresponden).

## Mutaciones (una por vez, después del commit, cada una revertida con `git checkout --`)

| # | Cambio | Resultado |
|---|--------|-----------|
| a | `I Go, You Go` a `I Go You Go` en `camino-content.ts` | 1 falla: «067-ping-pong-5-formatos pantalla 3» |
| b | `más difícil` a `mas difícil` (la constante `STAIRS_ENDS`, que usan las dos láminas de escalones del 066) | 2 fallas: «066-ping-pong-4-ejercicios pantalla 2» y «pantalla 3» |
| c | `text: 'tu compañero'` a `'tu companero'` (figura de regalo del 069) | 1 falla: «069-ping-pong-7-aura pantalla 4» |
| d | en el HTML 067, un `<li><b>EMOM</b><span>Uno por minuto.</span></li>` al final de `.flist` | 1 falla: «067-ping-pong-5-formatos pantalla 3» |
| e | `romanStates` del cierre del 069 con el último en `'done-now'` | 2 fallas: «069-ping-pong-7-aura pantalla 7» y el caso del cierre del VII |

Al final `git status --short` sin cambios y `git diff --exit-code` de `camino-content.ts` y del HTML 067 sale 0.

## Desvíos del plan

Ninguno de fondo. Detalles menores:

- Nombres del código, no del plan: en la figura `regalo` el campo es `text` (el plan decía `label` en la mutación c); en `escalones` el campo es `bars` (no `items`), tal como lo dejó 228-10.
- `STAIRS_ENDS` es una constante compartida por las dos láminas de escalones, así que la mutación b cae en las dos pantallas (2 y 3) y no solo en la 2.
- El cierre del VII usa «Tu camino, completo» como kicker (los otros cierres usan `CLOSING_KICKER`, «Tu camino empieza acá»); sale del HTML 069.

## Decisiones tomadas

- `+20` de la moneda del cierre del VII queda como texto del archivo: `AURA_AMOUNTS_UI` no tiene ese monto a propósito (su comentario dice que ninguna parte de la app lo escribe, porque lo manda el servidor) y no se toca el espejo, que está atado a la API por un test de sincronía. Lo mismo vale para el `+5` de la moneda del capítulo I (ya hecho en 228-10). El reproductor (228-12/13) debería preferir el monto que mande el servidor si lo hay; esto es solo el texto aprobado del sketch.
- `size` de las capturas: `full` si el HTML no pone clase (`registro-del-dia` en el 066, `entrenar-corta` en el 067), `mid` para `entrenar-cuerpo`, `oraculo-musculos` y `agora-corta`; ring `null` solo en `entrenar-cuerpo` y `agora-corta`, como dice el HTML.

## Textos para el alumno

Todos salen de los HTML aprobados 066 a 069; ninguno es [BORRADOR].

## Para Franco: cosas del HTML que parecen errores (copiadas tal cual, sin corregir)

- 068 pantalla 5: la pregunta es «Si tocás un músculo en Tus músculos, ¿qué ves?» y la respuesta correcta es «Qué hace y en qué ejercicios lo usás», pero el texto al acertar dice «Lo encontrás en Oráculo, en Tus músculos.», que responde «dónde» y no «qué ves». Lo mal contestado dice «Te dice qué hace ese músculo y en qué ejercicios lo usás.» (ese sí responde la pregunta).
- 068 pantalla 6: el cierre dice «El último se abre con tu próxima clase.» (en los demás capítulos dice «El V…», «El VI…»); es a propósito para no nombrar «VII», pero es el único.
- 069 pantalla 2: el título es «La energía que sumás entrenando» y la frase «El Aura se suma con cada clase:», pero la segunda fila es entrenar en la app los días que no venís (no es una clase). No cambia el sentido.
- 067 pantalla 3: «Hay más en El método, en el Oráculo.» mezcla «El método» (con mayúscula como nombre propio) y «el Oráculo»; no se tocó.

## Queda para Franco / siguientes planes

- `CAMINO_CARD_COPY` y `METODO_COPY` no están en este archivo: los agregan 228-19 y 228-12/27/28, que ya los crean si faltan.
- 228-12 y 228-13 (reproductor): leen de `CAMINO_CHAPTERS` y `caminoRichParts`; las figuras `escalones`, `reglas`, `lista`, `aura` y `regalo` necesitan su dibujo. Con la figura `escalones`, la etiqueta `tu versión` va en minúscula (la mayúscula es CSS del sketch).

## Self-Check: PASSED

- `src/modules/camino/camino-content.ts`, `test/camino/sketch-html.ts`, `test/camino/camino-content-vs-sketch.test.ts` y las 8 `.webp` de `src/assets/camino/` existen.
- Commits `504bd63d0` y `c22eb9d9f` presentes en `feat/primer-mes`.
- `git diff` de `package.json` y `pnpm-lock.yaml`: vacío. Los HTML de `.planning/sketches/` no se modificaron.
