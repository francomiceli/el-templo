---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 19
subsystem: app-mi-templo
tags: [camino, mi-templo, tarjeta, fail-open, ping-pong]
requirements: [REQ-09, REQ-10]
key-files:
  created:
    - el-templo-app/src/utils/camino-card-view.ts
    - el-templo-app/src/modules/camino/components/CaminoCard.vue
    - el-templo-app/test/camino/camino-card-view.test.ts
    - el-templo-app/test/camino/camino-card-source.test.ts
  modified:
    - el-templo-app/src/modules/camino/camino-content.ts
    - el-templo-app/src/modules/progression/utils/mi-templo-slots.ts
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/composables/useCardHadContentStorage.ts
    - el-templo-app/src/modules/progression/utils/__tests__/mi-templo-slots.test.ts
    - el-templo-app/src/composables/__tests__/useCardHadContentStorage.test.ts
    - el-templo-app/src/modules/camino/__tests__/camino-screens-source.test.ts
completed: 2026-12-16
---

# Fase 228 Plan 19: tarjeta de Tu camino en Mi Templo (app)

El alumno del camino nuevo ve en Mi Templo la tarjeta de siete columnas (I a VII) con el estado de cada ping pong; el alumno del camino viejo sigue viendo `ComienzoCard` exactamente como hoy. La decisión «qué tarjeta va» es una función pura (`pickMiTemploCaminoCard`) con tabla de casos. Si el estado del camino no cargó, falló o vino con forma rara, Mi Templo se dibuja igual, sin la tarjeta nueva y sin error visible.

## Commits

- `107e1c1a5` test(228-19): tabla de la vista y de la elección vieja/nueva (en rojo)
- `1783c594b` feat(228-19): vista de la tarjeta de Tu camino (+ `CAMINO_CARD_COPY` [BORRADOR])
- `21b477c97` feat(228-19): tarjeta de Tu camino en Mi Templo (componente, slot, cableado)
- `23257b21d` fix(228-19): el botón del paso queda en la misma fila que el texto (visto en la captura)

## Qué se hizo

- `utils/camino-card-view.ts` (puro; no toca `comienzo-view.ts`): `buildCaminoCardView(state)` y `pickMiTemploCaminoCard(input)`, `CAMINO_CARD_SKELETON_PX = 276`. La vista devuelve null si no hay estado, si `card !== 'pingpong'`, si los siete están completos o si `steps` no son exactamente siete pasos 1 a 7 con estado conocido (forma rara = sin tarjeta). El panel ofrece el paso de número más bajo entre `disponible` y `salteado` y lista el resto en `others`; sin ofrecibles, `esperando` con el primer bloqueado, sin número de clases.
- `pickMiTemploCaminoCard` (tabla exacta del plan): `pingpong` → `camino`; `none` → `none`; `viejo` → `comienzo` si es visible, si no `none`; sin estado utilizable (null, `card` desconocido o no-objeto): modo `nuevo` → `pending` mientras no cargó y `none` cargado (F8: nunca `ComienzoCard` a quien es nuevo); modo `viejo`/`desconocido` → `comienzo` si es visible (como hoy, REQ-06).
- `CaminoCard.vue`: mismo esqueleto visual y estilos que `ComienzoCard` (clases `camino-card__*`); salteado = columna dorada con opacidad 0,7. Botón del paso ofrecido + lista «También te esperan» con una fila-botón por cada otro paso; panel de espera sin botón. Emite `open(step)`. Sin `ResizeObserver`/medición de layout, sin animaciones, sin azul.
- `mi-templo-slots.ts`: clave `camino` en `MI_TEMPLO_CARD_KEYS` (después de `comienzo`), `MiTemploSlotsInput.camino`, `MiTemploSlots.camino`, `records.camino` con la misma regla de `comienzo`. `useCardHadContentStorage.ts`: `'camino'` en `CardKey` y en las claves aceptadas (el formato guardado no cambia; una clave más, opcional y booleana).
- `MiTemplo.vue`: `caminoChoice` (computed con la función pura) y `caminoView`; `comienzo.count = caminoChoice === 'comienzo' ? 1 : 0` (con estado nulo y modo viejo da lo mismo que hoy); `camino.count = caminoChoice === 'camino' && caminoView !== null ? 1 : 0`. Template: `CaminoCard` y su esqueleto justo antes del bloque de `ComienzoCard`, que queda IGUAL. `onOpenCaminoStep(step)` → `router.push({ name: 'camino-ping-pong', params: { step } })` con `.catch` + `log.warn` (queda en Mi Templo). `onMounted`: `void caminoStore.load()` sin `await`, al lado del de El comienzo.

## Resultados reales (todo en primer plano)

- `test/camino/camino-card-view.test.ts`: 43 de 43 (tabla de la vista, tabla de la elección, casos a, b, c, d del plan, forma rara, ocho pasos).
- `test/camino/camino-card-source.test.ts`: 15 de 15.
- `mi-templo-slots.test.ts` (+4 casos de `camino`) y `useCardHadContentStorage.test.ts` (+1 caso): verdes.
- Caracterización y camino, sin tocar: `test/puertas-de-entrada.test.ts`, `-arranque`, `-deep-link`, `test/router-guard.test.ts`, `test/camino` y `src/modules/camino`: 19 archivos, 800 de 800. `git diff 771b0c20f -- test/puertas-de-entrada*.test.ts` sin líneas quitadas (0). `ComienzoCard.vue` y `comienzo-view.ts` idénticos a `771b0c20f`.
- Suite entera de la app: 294 archivos, 6876 de 6876 (antes 6813).
- `eslint` sobre `src/modules/camino`, `src/modules/progression`, `src/composables`, `camino-card-view.ts` y `test/camino`: limpio. `prettier --check`: limpio.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.

## Mutaciones (de a una, revertidas; árbol limpio al final)

Vista y elección (12): `others` invertido, disponible antes que salteado, F8 con `nuevo` que cae a la vieja, `viejo` ignorando `comienzoVisible`, `none` que muestra la vieja, `pending` que pasa a `none`, modo viejo sin estado que ignora la vieja, etiqueta de Aura siempre, salteado no ofrecible, `card !== 'pingpong'` invertido: todas en rojo. Sobreviven 2: (a) sacar el chequeo «siete completos» es EQUIVALENTE (sin ofrecibles ni bloqueados la vista ya devuelve null); (b) sacar el chequeo de longitud 7 sobrevivió al principio y se agregó el caso «ocho pasos»: ahora cae.
Cableado (8): sin `caminoStore.load()`, con `await`, conteo de `comienzo` directo, conteo de `camino` sin vista válida, `ResizeObserver` en el componente, `entryMode` fijo, ruta equivocada, orden de las tarjetas invertido: todas en rojo.

## Captura (mejor esfuerzo, 2 intentos con el método de 228-14)

Corrió (motor B, Chrome de Windows sin ventana, API simulada; script temporal fuera del repo). Salida en `.docs/capturas-228/tarjeta/` (ignorada por git): `1-saltado-y-listo.png`, `2-tres-completos.png`, `3-viejo.png` (se ve `ComienzoCard`, igual que hoy). Mediciones a 390 px: tarjeta con el I salteado y el II en la lista 344 px (la primera pasada, con el botón bajando solo, medía 417: se corrigió en el commit `23257b21d`); I a III completos esperando el IV 258,6 px; tarjeta vieja 275,5 px.

## Desvíos y decisiones tomadas

- **Esqueleto: se queda en 276 px** (el plan pedía ajustarlo si la captura 1 difería más de 4 px). La captura 1 es el caso de más alto porque trae la lista de otros pasos (344 px); sin lista el panel mide lo mismo que el de El comienzo (344 menos los 68 px de la lista da unos 276) y esperando 258,6. El esqueleto solo se dibuja si la última vez hubo tarjeta, y el caso común es un solo paso ofrecido.
- **`useCardHadContentStorage.ts` toca fuera de `files_modified`:** `'camino'` tenía que ser una `CardKey` válida para reservar el lugar (`MI_TEMPLO_CARD_KEYS: readonly CardKey[]`). El formato guardado no cambia (clave opcional, la sanitización sigue descartando lo desconocido), por eso no frené.
- **Tests existentes editados (ninguno de caracterización), por el campo/clave nuevos:** `mi-templo-slots.test.ts` (`baseInput` suma `camino`; las listas de claves y de `records` suman `camino`; el caso de la secuencia de esqueletos pone `camino` pendiente) y `camino-screens-source.test.ts` (228-13): el inventario de componentes del reproductor ahora incluye `CaminoCard.vue`, y la afirmación de los .vue sin textos del alumno / sin medir layout / sin console se aplica también a la tarjeta (pasa).
- **`tag` lleva también `spark`** (`✦`, como `ComienzoCard`): el plan decía `{ text; ariaLabel }`. `CAMINO_CARD_COPY.tagAura(n)` devuelve `{ text, spark, ariaLabel }`.
- **Nombres de la API usados tal cual del código:** `useCaminoStore().state/loaded/lastLoadOk/load()`, `resolveCaminoEntryMode`, `CaminoEntryMode` (de `modules/camino/entry`), `caminoChapter(step).roman/title`, ruta `camino-ping-pong` con `params.step` string. El plan los nombraba igual; sin diferencias.
- **El panel ofrece el pendiente con otra línea:** `lineSalteado` («Lo dejaste para después.») para un paso salteado y `lineListo` para uno disponible; el botón dice «Empezar» en los dos casos (el plan solo definía `actionListo`).
- **`card: 'none'` con modo viejo no dibuja ni la vieja** (fila de la tabla del plan). El servidor decide `none`/`viejo` (228-07): si algún alumno actual recibiera `none` por error perdería la tarjeta vieja; el plan 228-18 comprobó que las variantes del alumno actual reciben `viejo`.
- Los archivos de test del plan viven en `test/camino/` (el inventario de 228-13/17 vive en `src/modules/camino/__tests__/`): se respetaron las rutas del plan.
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), como en planes anteriores.

## Textos [BORRADOR] para que Franco confirme (`CAMINO_CARD_COPY`, `camino-content.ts`)

No hay sketch de esta tarjeta; todos salen del molde de `COMIENZO_CARD_COPY` y del contenido. Ninguno lleva mínimos ni cantidades de clases.

- `header`: «Tu camino»
- `subtitle`: «Conceptos para entrenar en El Templo» (el mismo subtítulo de El comienzo)
- `actionListo`: «Empezar»
- `othersTitle`: «También te esperan»
- `lineListo`: «Está listo para vos.»
- `lineSalteado`: «Lo dejaste para después.»
- `waitingLine`: «Se abre con tu próxima clase.»
- `loadingCard`: «Cargando Tu camino»
- `stateWord` (lo lee el lector de pantalla): «Completado», «Pendiente» (salteado), «Listo» (disponible), «Se abre con tus clases» (bloqueado)
- `stepLabel(roman)`: «PASO IV · DE VII»; `stepAria(n)`: «Paso 4 de 7»; `columnAria`: «Paso 4 de 7, Listo»; `otherAria`: «IV, Los ejercicios, Listo»
- `tagAura(n)`: etiqueta «+20 ✦» y para el lector «+20 de Aura al completar los siete»

Los títulos de los pasos («Tu app», «Cómo es una clase», …) salen de `CAMINO_CHAPTERS` (sketches aprobados). `test/camino/camino-content-vs-sketch.test.ts` sigue 149 de 149, sin aflojar afirmaciones.

## Para Franco / UAT

- Mirar en el teléfono: con el I salteado y el II disponible la tarjeta ofrece el I y lista el II; tocar cualquiera abre `/tu-camino/N`.
- La columna del paso pendiente (salteado) se distingue poco del disponible (misma dorada, opacidad 0,7): decidir si se quiere otra señal.
- Confirmar los textos [BORRADOR] de arriba.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: la tarjeta solo lee el estado propio (`GET /members/camino/state`) y navega; el servidor decide si un paso está habilitado.

## Self-Check: PASSED

- Archivos creados y commits `107e1c1a5`, `1783c594b`, `21b477c97`, `23257b21d` verificados en `feat/primer-mes`.
