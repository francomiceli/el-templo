# Plan 227-21b: la pieza del aviso de semana y mes mantiene su proporción

Arreglo puntual, sin PLAN.md (el pedido del orquestador fue el plan).

## Qué cambió

`el-templo-app/src/modules/share/components/PeriodNoticeSlide.vue` (solo CSS):

- `.period-slide` `padding-top`: `calc(76px + env(safe-area-inset-top, 0px))` (antes 48 px). La «×» (`.batch__x`) mide 44 px y está a `26px + safe-area` del borde: termina en 70 px; la pieza empieza 6 px por debajo. No se tocó la «×».
- `.period-slide__stage`: `container-type: size` dentro de `@supports (width: 1cqw)`.
- `.period-slide__frame`: las reglas viejas quedan como respaldo; dentro de `@supports (width: 1cqw)`: `height: auto; max-height: none; width: min(100cqw, calc(100cqh * 9 / 16), calc(58vh * 9 / 16));` (el `aspect-ratio: 9 / 16` da el alto). Sass lo evalúa y emite `min(100cqw, 56.25cqh, 32.625vh)`, CSS válido y equivalente.

Test de fuente `splash-slides-source.test.ts`: ajustada la afirmación del `padding-top` (76 px); sumados un test que exige el respaldo y la regla con unidades de contenedor, y otro que prohíbe medir layout desde JS en `PeriodNoticeSlide.vue`.

## Verificaciones

- `vitest run src/modules/share/__tests__`: 52 archivos, 1467 tests en verde.
- Vitest completo de la app: 266 archivos pasan, 1 falla (`test/level-display.test.ts`, 2 tests, el rojo admitido); 5795 tests pasan.
- `check.sh app`: total 8, nuevos 0. eslint de lo tocado: sin salida (limpio).
- Capturas `--only='^tanda-'`: 0 fallos, servidor apagado (`OK-apagado`).

## Lo visto en las capturas

- 390 (`tanda-3-mes`, `tanda-1-semana`, `tanda-5-semana`): marco 9:16 sin bandas, «×» por encima de la pieza sin tocarla, título, texto, «Compartir» con «+2» y «Ahora no» enteros.
- 360 (`tanda-3-mes-360`): el defecto desaparece: el marco es 9:16 (aprox. 605x1075), con aire a los lados y la «×» queda libre sobre fondo oscuro.
- 320 (`tanda-3-mes-320`): marco 9:16 más angosto, sin bandas; todo se ve entero y nada se pisa.
- Hazaña (`tanda-3-hazana-360`): sin cambios.

## Supuestos y desvíos

- En `227-VERIFICATION.md` no había ninguna mención a una base de admin de 43 (ya decía 44); se dejó 44 y se anotó.
- `tarjeta-ambas-320.png` ya no estaba en `.docs/capturas-227/` (carpeta ignorada por git); no hubo nada más que borrar, todas las capturas presentes corresponden a nombres del script.
- La pregunta 22 del UAT habla de 4 renglones a 320 px; el orquestador indicó 3. Se agregó la pregunta 39 con 3 según su nota; conviene reconciliar ambas.
- Preguntas 39 y 40 sumadas al UAT (renglones de ejercicios a 320; contraste de «MI SEMANA» con el relieve «la barra»).
