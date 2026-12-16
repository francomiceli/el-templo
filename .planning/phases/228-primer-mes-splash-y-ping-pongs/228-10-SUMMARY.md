---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 10
requirements: [REQ-15]
completed: 2026-12-16
---

# Phase 228 Plan 10: Contenido de Tu camino, capítulos I a III

Archivo único de textos del camino nuevo (`camino-content.ts`) con el contrato completo y los capítulos I, II y III copiados de los HTML aprobados 063, 064 y 065 (20 pantallas: 7, 6, 7), más un parser propio de esos HTML y el test que los compara. Solo app; sin API, sin migraciones, sin dependencias nuevas.

## Qué se hizo

1. `src/types/camino.ts`: `CaminoStepNumber`, `CaminoGoal`, `CaminoPainPoint` (las 6 claves de `PainPoint`; no importa nada de `modules/onboarding`).
2. `src/modules/camino/camino-content.ts`: todos los tipos del contrato, `CAMINO_CHAPTERS` (I a III), `CAMINO_FEEDBACK`, `CAMINO_BACKGROUNDS`, `caminoChapter` y `caminoRichParts` (negrita `**x**` e ícono `[icon:x]`; marca sin cerrar lanza).
3. `test/camino/sketch-html.ts`: parser propio (tokenizador por una expresión regular, pila de elementos, entidades, helpers `findAll/findOne/textOf/richTextOf/percent`, `parseSketchScreens/Feedback/Total`). Lanza `pantalla N: texto sin mapear «…»` si algo del HTML queda sin ubicar, y `figura sin parser: .x` para las figuras de 066-069 (las suma 228-11).
4. `test/camino/camino-content-vs-sketch.test.ts`: 33 casos del parser y de `caminoRichParts`, y 47 casos del contenido contra los HTML (20 pantallas con nombre `${sketch} pantalla ${n}`, feedback, total, secuencia de `kind` escrita a mano, kickers, imágenes byte a byte, fondos de `public/`, texto sin HTML ni enlaces, marcas solo en párrafos y pasos, claves de objetivo contra `CAMINO_GOALS` de la API leída como texto, dolor contra `QUIZ_QUESTIONS_V2`).
5. 4 capturas copiadas a `src/assets/camino/` (`barra`, `reservas-corta`, `mi-templo-corta`, `entrenar-corta`), `cmp` byte a byte contra el sketch. Los fondos NO se copiaron: `public/bar-train2.webp` y `public/bars-open.webp` ya eran iguales (el test lo comprueba).

## Commits

- `53a06e8d9` feat(228-10): tipos del contenido de Tu camino y parser propio de los sketches
- `4180dbe98` feat(228-10): capítulos I a III de Tu camino copiados de los sketches 063-065

## Tests (resultados reales)

- `vitest run test/camino/camino-content-vs-sketch.test.ts`: 1 archivo, 80 tests pasados, 0 fallados (tras la Tarea 1 eran 33).
- `vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts`: 3 archivos, 82 tests pasados (44 + 23 + 15), archivos sin cambios.
- `vitest run` (suite entera de la app): 277 archivos, 6174 tests pasados, 0 fallados.
- `typecheck-app.sh`: `9 errores, 0 nuevos contra la base`, sale 0.
- `eslint -c ./eslint.config.js src/modules/camino src/types/camino.ts test/camino`: sale 0, sin avisos. `prettier --check`: limpio.
- API y admin: no corridos (el plan no los toca).

## Mutaciones (una por vez, corridas después del commit, revertidas con `git checkout --`)

| # | Cambio | Resultado |
|---|--------|-----------|
| a | `Sin atajos.` a `Sin atajo.` en `camino-content.ts` | 1 falla: «063-splash-primer-login pantalla 1» |
| b | `Athlos / Epikos` a `Athlos/Epikos` | 1 falla: «064-ping-pong-2-clase pantalla 2» |
| c | en el HTML 065, `<p class="sobra">texto suelto</p>` antes de `weeks-cap` | cae con `pantalla 3: texto sin mapear «texto suelto»` (en las pruebas de 065 que parsean el HTML) |
| d | `correct` de 064 pantalla 4 a «Desafío final» | 1 falla: «064-ping-pong-2-clase pantalla 4» |

Después de las cuatro, `git diff --exit-code` de `camino-content.ts` y del HTML 065 sale 0 y `git status` limpio.

## Desvíos del plan

Ninguno de fondo. Detalles menores:

- El plan pide un test con nombre `${sketch} pantalla ${n}` como `it.each`; quedó como un `it` por pantalla dentro de un `describe.each` por capítulo (mismo nombre, mismo efecto).
- El parser se hizo estricto además de lo pedido: entidad desconocida lanza, `<` suelto lanza, `.shot` con hijos raros lanza, número romano con clases raras lanza, `.close-wrap` que no es bienvenida ni cierre lanza.

## Decisiones tomadas

- `size` de la captura de 064 pantalla 3 paso 2 es `full` (el HTML no le pone `tall`); la de 063 pantalla 2 y 3 paso 2 son `tall`.
- Textos que se repiten en los HTML quedaron como constantes del archivo (`TAP_HINT`, `NEXT_BUTTON`, etc.); ninguno se arma por concatenación.
- `kicker` de `dolor` es `null` y «Según tus experiencias anteriores:» va en `lead` (choque con el outline, ya previsto en el plan).

## Textos para el alumno

Todos salen de los HTML aprobados 063-065; ninguno es [BORRADOR].

## Para Franco: cosas del HTML que parecen errores (copiadas tal cual, sin corregir)

- 064 pantalla 4, mensaje de error: «Arranca con la entrada en calor (Pyros).» usa «Arranca» (tercera persona) mientras el mensaje de acierto dice «Siempre arrancás con Pyros…» (voseo). Las demás respuestas de error usan voseo («Escaneás», «Es en…»).
- 064 pantalla 5: la opción correcta y los mensajes dicen «En Entrenar, con el ?» y «Cada bloque tiene su ? en Entrenar.» con un signo de pregunta de texto, mientras que en la pantalla 3 el mismo botón es un ícono (`help_outline`). Puede ser intencional (el «?» como símbolo), pero el signo no es el ícono.
- 063 pantalla 6 (objetivo): no hay opción de «ninguno»; con 4 objetivos el alumno tiene que elegir uno para seguir (el botón «Listo» solo aparece al elegir).
- 065 pantalla 6: las 6 opciones de dolor muestran una sola frase final («La constancia no se fuerza. Se construye con estructura.»), por decisión de CONTEXT.

## Queda para Franco / siguientes planes

- 228-11 suma los capítulos IV a VII y el parser de las figuras `.stairs`, `.rules`, `.flist`, `.earn`, `.gift` (hoy lanzan `figura sin parser`). Al sumarlos, el caso `CAMINO_CHAPTERS.map(c => c.step)` pasa a `[1..7]` y `flatMap(screens)` a 46 pantallas; ajustar `EXPECTED_KINDS`, los títulos y los `sketch` del test.
- No hay `CAMINO_CARD_COPY` ni `METODO_COPY` (los agregan 228-19 y 228-12/27/28).

## Self-Check: PASSED

- `src/types/camino.ts`, `src/modules/camino/camino-content.ts`, `test/camino/sketch-html.ts`, `test/camino/camino-content-vs-sketch.test.ts` y las 4 `.webp` de `src/assets/camino/` existen.
- Commits `53a06e8d9` y `4180dbe98` presentes en `feat/primer-mes`.
- `git diff` de `package.json` y `pnpm-lock.yaml`: vacío. Los 7 `index.html` de los sketches están versionados y no se modificaron.
