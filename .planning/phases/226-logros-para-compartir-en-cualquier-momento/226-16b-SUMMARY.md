---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 16b
subsystem: app
tags: [share, achievements, mi-templo, header, coins, css, container-queries]
requires: ["226-12", "226-16"]
provides:
  - "Fila de monedas de la barra de Mi Templo que se adapta al ancho de la columna del nombre y no pisa la ficha de Aura"
key-files:
  modified:
    - el-templo-app/src/modules/share/components/AchievementMedals.vue
    - el-templo-app/src/modules/share/components/AchievementCoin.vue
    - el-templo-app/src/components/__tests__/mi-templo-medals-source.test.ts
metrics:
  tasks: 1
  commits: 1
---

# Phase 226 Plan 16b: La fila de monedas se adapta a la barra Summary

Arreglo del hallazgo del plan 16: a 360 px la fila de monedas (`flex: none`, ~177 px) pisaba la ficha de Aura. Ahora la moneda y su contramarca salen de una sola variable CSS calculada del ancho real de la columna del nombre, y si ni al mínimo entran en una línea la fila pasa a dos por línea.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `b6d937f77` | fix(226-16b): la fila de monedas se adapta al lugar de la columna del nombre |

Más el commit de este resumen.

## Qué se hizo

- `AchievementMedals.vue`: la raíz `.medals` es un contenedor (`container-type: inline-size`) y adentro va `.medals__row`. Toda la fila sale de `--coin`: `clamp(25px, (100cqw - 9px) / 4.9412, 34px)`. Cada ítem mide `--coin` más el corrimiento de su contramarca (8/34 de la moneda), cuatro ítems y tres huecos de 3 px son `4 × 1,2353 × --coin + 9`. El esqueleto de carga usa la misma variable (misma fila, mismo alto: 46 px fijo para el área tocable).
- Sin lugar para cuatro monedas de 25 px (ancho menor a 132,5 px, `@container`), la fila pasa a una grilla de 2 columnas con la moneda otra vez a 34 px: dos por línea, más alta, sin pisar la ficha ni salirse.
- `.medals` tiene `margin-right: -8px`: la fila usa 8 de los 16 px de separación con la ficha (necesario para que Sofía a 390 px llegue a 34 px). Siempre quedan 8 px libres.
- `AchievementCoin.vue`: prop `fluid`. Con ella el tamaño de la imagen, el relleno derecho/inferior y la letra salen de `--coin` con las proporciones de 34 px (relleno 8/34 y 4/34, letra `max(8px, --coin × 10/34)`); sin medidas en línea. Sin `fluid` todo queda igual (Mis hazañas, aviso y piezas no cambian). `width`/`height` del `<img>` siguen en `size` (WebKit); el CSS los pisa.
- `MiTemploHeader.vue` y `HazanasDemoPage.vue` no cambian: la demo usa el componente real, así que reproduce la estructura.
- Tests: 8 candados nuevos en `mi-templo-medals-source.test.ts` (contenedor, `--coin` con `cqw`, fila sin ancho fijo ni `flex: none`, `flex-wrap` base y 2 × 2, `-8px`, `fluid` en la moneda y en el esqueleto, `AchievementCoin` fluid sin medidas en línea). Ningún test existente se editó.

## Mecanismos y soporte

- Soporte: `container-type`, `@container` y las unidades `cqw` existen desde Safari/iOS 16 y Chrome 105 (WebView de Android). En iOS 15 o menos el bloque `@supports (width: 1cqw)` y el `@container` no se aplican y queda la base: moneda de 28 px y `flex-wrap: wrap` (la fila baja de línea cuando no entra; sin pisar nada, sin ajuste fino). `aspect-ratio` no se usa. El target de Vite del proyecto dice `safari14`: ese grupo de iOS cae en la base.
- Alternativa descartada para el caso extremo (ver Desvíos).

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| Tests de fuente (`mi-templo-medals-source` 20, `demo-hazanas-source` 19, `mis-hazanas-source` 32, `hazana-splash-source` 15, `utils/mi-templo-header` 10) | 96 en verde |
| `vitest run src/components/__tests__ src/modules/share` | 50 archivos, 1410 tests en verde |
| `check.sh app` | `app total 8 nuevos 0` |
| ESLint y Prettier sobre los 3 archivos | limpios |
| Mutaciones (después de commitear, deshechas con `git checkout` del archivo) | sin `container-type`, `--coin` fijo en 34, fila `flex: none`, sin `fluid` en la moneda: cada una hace caer su candado |

## Medidas del DOM (Chrome de Windows sin ventana, `quasar dev`, `getBoundingClientRect`)

«Borde der.» es el mayor `right` entre las monedas, sus contramarcas y los botones; «Holgura» es el borde izquierdo de la ficha menos ese borde. Mínimo en las 20 combinaciones: 8,0 px. Ninguna moneda sale de la barra.

| Ancho | Alumno | Columna (px) | Moneda (px) | Letra (px) | Líneas | Borde der. de la última moneda y su contramarca | Borde izq. de la ficha | Holgura |
|---|---|---|---|---|---|---|---|---|
| 320 | Sofía | 100.2 | 34.0 | 10.0 | 2 | 171.0 | 200.2 | 29.2 |
| 320 | Tomás | 112.1 | 34.0 | 10.0 | 2 | 171.0 | 212.1 | 41.1 |
| 320 | Joaquín | 112.1 | 34.0 | 10.0 | 2 | 171.0 | 212.1 | 41.1 |
| 320 | Valentina | 112.1 | 34.0 | 10.0 | 2 | 171.0 | 212.1 | 41.1 |
| 320 | María Guadalupe | 84.8 | 34.0 | 10.0 | 2 | 171.0 | 184.8 | 13.8 |
| 360 | Sofía | 140.2 | 28.2 | 8.3 | 1 | 232.1 | 240.2 | 8.0 |
| 360 | Tomás | 152.1 | 30.6 | 9.0 | 1 | 244.0 | 252.1 | 8.1 |
| 360 | Joaquín | 152.1 | 30.6 | 9.0 | 1 | 244.0 | 252.1 | 8.1 |
| 360 | Valentina | 152.1 | 30.6 | 9.0 | 1 | 244.0 | 252.1 | 8.1 |
| 360 | María Guadalupe | 124.8 | 25.0 | 8.0 | 1 | 216.8 | 224.8 | 8.0 |
| 390 | Sofía | 170.2 | 34.0 | 10.0 | 1 | 261.0 | 270.2 | 9.2 |
| 390 | Tomás | 182.1 | 34.0 | 10.0 | 1 | 261.0 | 282.1 | 21.1 |
| 390 | Joaquín | 182.1 | 34.0 | 10.0 | 1 | 261.0 | 282.1 | 21.1 |
| 390 | Valentina | 182.1 | 34.0 | 10.0 | 1 | 261.0 | 282.1 | 21.1 |
| 390 | María Guadalupe | 154.8 | 31.1 | 9.2 | 1 | 246.7 | 254.8 | 8.1 |
| 430 | Sofía | 210.2 | 34.0 | 10.0 | 1 | 261.0 | 310.2 | 49.2 |
| 430 | Tomás | 222.1 | 34.0 | 10.0 | 1 | 261.0 | 322.1 | 61.1 |
| 430 | Joaquín | 222.1 | 34.0 | 10.0 | 1 | 261.0 | 322.1 | 61.1 |
| 430 | Valentina | 222.1 | 34.0 | 10.0 | 1 | 261.0 | 322.1 | 61.1 |
| 430 | María Guadalupe | 194.8 | 34.0 | 10.0 | 1 | 261.0 | 294.8 | 33.8 |


## Capturas (no se commitean)

`/home/franco/projects/et-compartir-logros/.docs/capturas-226/barra-16b/`: `barra-320.png`, `barra-360.png`, `barra-390.png`, `barra-430.png` (los cinco alumnos, escala 2) y `medidas.json`. Script: `.docs/tools/capturas-226-16b.cjs`. Miradas una por una: en ninguna la ficha tapa una moneda; a 390 y 430 Sofía, Tomás, Joaquín y Valentina se ven a 34 px como en el sketch; a 360 se achican (25 a 30 px) y el número se lee; a 320 la fila queda en dos por línea.

## Supuestos

- Mínimo de 25 px y no 26: a 360 px con «12.480» («María Guadalupe») el ancho disponible es 132,8 px y con 26 px habría saltado a 2 × 2 en el celular más común; con 25 entra en una línea (letra de 8 px, legible en la captura). El enunciado decía «~26».
- La letra de la contramarca nunca baja de 8 px.
- 8 px de la separación con la ficha se ceden a la fila (ver arriba).
- El alto del botón queda fijo en 46 px aunque la moneda sea más chica: la barra no cambia de alto entre 360 y 430 con una línea de monedas (96 px).

## Desvíos

- **Caso extremo en 2 × 2 y no a todo el ancho debajo de la barra.** El enunciado pedía, si ni al mínimo entra, ocupar el ancho completo debajo de foto, nombre y ficha. Con CSS solo, eso exige conocer el ancho de la ficha (varía por alumno) desde un ancestro: una consulta de contenedor solo puede cambiar a sus descendientes, y el ancho de la columna no sirve para sacar la fila de la columna. Las salidas eran medir con JavaScript (el repo evita medir layout y escribir estado, ver el antecedente de WebKit) o cortes fijos por ancho de pantalla. Se eligió el mecanismo más simple que garantiza no pisar: 2 × 2 dentro de la misma columna, con la moneda otra vez a 34 px. Costo: la barra pasa de 96 a 145 px de alto cuando pasa (320 px en todos los alumnos; 360 px con 5 cifras ya no, gracias al mínimo de 25). Si se prefiere el ancho completo, hay que pasar a una medición en JS o a una grilla en `MiTemploHeader` con un corte por ancho.
- A 320 px los cinco alumnos caen en 2 × 2 (la columna deja 85 a 112 px). Es el caso previsto por el enunciado, solo que ya con Aura de 4 cifras.

## Bugs o sorpresas

- Los botones de variantes de la demo (`.hd__nav`) se salen por la derecha a 320 px y 360 px en la captura: es la demo del plan 16, no la barra; no se tocó.
- Probado solo en Chrome: Safari/iOS no se pudo medir desde WSL. A comprobar en teléfono (UAT) en iOS 16+ y, si se quiere, en iOS 15.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno.
