---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 21
subsystem: revision-capturas
tags: [capturas, ui-spec, agora, demo]
requires: [227-20]
affects: [227-22]
key-files:
  modified:
    - el-templo-app/src/modules/agora/components/AgoraPeriodCard.vue
    - el-templo-app/src/modules/agora/utils/agora-period-card.ts
    - el-templo-app/src/pages/ResumenDemoPage.vue
    - el-templo-app/src/modules/share/demo-resumen.ts
requirements-completed: [SM-11]
completed: 2026-12-12
---

# Phase 227 Plan 21: Revision de capturas Summary

Se arreglo el corte de los ejercicios dentro de un ejercicio en la tarjeta de Agora, la demo acepta `ancho` real, y se recapturo todo lo que cambia. La revision de capturas quedo INCOMPLETA: ver "Pendiente".

## Commits

- `b4074cb08` fix(227-21): cada ejercicio de la tarjeta de Agora entero en su renglon
- `2f4e48dfd` feat(227-21): parametro ancho en la demo del resumen (320, 360, 390, 430)

## Cambios

1. **Ejercicios enteros (defecto 1 del plan 20).** `agora-period-card.ts` exporta `EXERCISE_SEPARATOR` (' · ') y `splitExerciseLine(line)`; `exerciseLineText` devuelve EXACTAMENTE lo mismo (sus tests no se tocaron). `AgoraPeriodCard.vue` dibuja un `<span class="apc__ex">` por ejercicio con `white-space: nowrap`; el separador va fuera, como texto ` · ` (el punto queda pegado al ejercicio anterior y el corte cae despues). Sin medir layout desde JS. Test de fuente: se reemplazo la interpolacion `{{ view.exercises }}` por las afirmaciones del `v-for`, el span y el `nowrap`; test nuevo de `splitExerciseLine` (2 casos). Antes: «+ de 1 / min de plancha»; despues: «+ de 15 dominadas · + de 1 min de vertical ·» / «+ de 1 min de plancha · + de 75 squats».
2. **`ancho` en `/resumen-demo`** (320, 360, 390, 430; otro valor o ausente = 390): `DEMO_ANCHOS`, `anchoOf`, campo `ancho` en `ResumenDemoQuery`, `:style="phoneStyle"` en los dos marcos. Tests: lectura de los 4 valores, 6 valores raros y parametro repetido; test de fuente de los 2 `:style`.
3. Script `.docs/tools/capturas-227.cjs` (ignorado por git): se reemplazo `tarjeta-ambas-320` por 16 capturas a 320 y 360 (`tarjeta-ambas-semana|mes-<a>`, `tanda-3-hazana-<a>`, `tanda-3-mes-<a>`).

## Verificaciones

- Vitest completo de la app: 266 archivos pasaron, 1 fallo; 5792 tests pasaron, 2 fallaron (solo `test/level-display.test.ts`, el rojo admitido).
- `check.sh app`: `app total 8 nuevos 0`.
- eslint de los 8 archivos tocados: codigo 0, sin salida.
- Recaptura (`--only`, `OK-apagado`, 0 fallos, intento 1): `tanda-3-mes`, las 8 `tarjeta-*` de 390 y las 8 nuevas de 320/360.

## Lista de control de capturas

Abiertas por mi con Read en este plan (cumplen UI-SPEC salvo lo dicho):

- `tarjeta-ambas` (390, recapturada): relieve de 64 px fundido al crema, «TU RESUMEN» con encabezado de ENCUENTROS, control SEMANA | MES con SEMANA elegida, «MI SEMANA» legible sobre el relieve, 4 SESIONES, periodo, ejercicios en 2 renglones sin cortar dentro de ejercicio, «Compartir» con ficha +2. Bien.
- `tarjeta-compartida-semana` (390, recapturada): boton de contorno y «Ya sumaste el +2». Bien.
- `tarjeta-ambas-mes-320`: 14 SESIONES, «Noviembre de 2026», nada cortado, ficha +2 entera; los 4 ejercicios caen en 4 renglones (cada uno entero). Cumple legibilidad; ver pregunta 1.
- `tanda-3-mes-320`: tres barras (2 encendidas), «×», pieza 9:16 entera, «Tu mes esta listo» y periodo, «Compartir» con +2 y «Ahora no» enteros. Bien.
- `tanda-3-hazana-320`: barras, «×», «NUEVA HAZANA», moneda, titulo en 2 renglones, «LA OLIMPICA», texto en 4 renglones, pie entero. Bien.

Ya miradas por el orquestador (no las reabri): `tanda-3-primero`, `tanda-3-mes` (390 original), `tarjeta-ambas` original.

## Pendiente (NO verificado por mi: se me acabo el contexto)

No abri con Read: `tanda-3-semana`, `tanda-3-vuelta-semana`, `tanda-3-vuelta-mes`, `tanda-3-compartido-primero`, `tanda-3-pista`, `tanda-1-semana`, `tanda-1-semana-compartida`, `tanda-5-primero|mes|semana`, `tarjeta-ambas-mes`, `tarjeta-ambas-barra`, `tarjeta-ambas-atleta`, `tarjeta-mes`, `tarjeta-compartida`, `tarjeta-nada`, `antes/*` (5; el plan 20 ya las comparo por hash: igual salvo ruido de antialiasing), y las nuevas `tarjeta-ambas-semana-320`, `tarjeta-ambas-semana-360`, `tarjeta-ambas-mes-360`, `tanda-3-hazana-360`, `tanda-3-mes-360`. Los renglones de ejercicios de `tarjeta-*` de 390 se pueden dar por arreglados por el mismo CSS, pero no por haberlos visto. La descripcion del plan 20 de esas capturas (en `227-20-SUMMARY.md`) sigue siendo la unica revision que tienen. Hace falta un ejecutor que las abra una por una; las capturas estan en `.docs/capturas-227/`.

## Preguntas para Franco (gusto, no se toco)

1. A 320 px la linea de ejercicios ocupa 4 renglones (uno por ejercicio) y a 390 dos; el plan pedia «dos como maximo». Es lo que sale de no cortar dentro de un ejercicio: ¿se acorta el texto o se acepta?
2. El punto separador queda al final del renglon («… de vertical ·»): ¿se prefiere sin el al cortar?
3. Pista de deslizar y posicion de la «×»: UAT en telefono (no se tocaron).

## Supuestos y desvios

- Separador como texto con espacio no cortable antes del punto (el corte cae tras el punto).
- Se uso `splitExerciseLine` sobre `view.exercises` en el componente en vez de sumar un campo a `PeriodCardView` (evita romper los `toEqual` existentes).
- Una linea de un test de fuente se piso por error con un `sed` y se restauro antes de commitear (el diff final solo cambia las lineas del plan).
- Desvio: revision de capturas parcial (ver Pendiente).

## Self-Check: PASSED (commits y archivos existen; la revision visual completa NO)
