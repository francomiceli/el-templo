---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 20
subsystem: verificacion
tags: [suite, capturas, comparacion, chrome]
requires: [227-19]
provides:
  - suite local de la fase verificada
  - script `.docs/tools/capturas-227.cjs` y 26 capturas en `.docs/capturas-227/` (no se commitean: `.docs/` esta ignorado)
affects: [227-21]
key-files:
  created:
    - .docs/tools/capturas-227.cjs (ignorado por git)
  modified: []
requirements-completed: [SM-11]
completed: 2026-12-12
---

# Phase 227 Plan 20: Suite local y capturas Summary

Toda la suite local da lo esperado (solo los rojos admitidos), y hay 21 capturas reales de la tanda y la tarjeta de Agora mas 5 de comparacion de las piezas viejas. No se toco codigo: no hay commits de codigo en este plan.

## Commits

- Solo el de este resumen (`docs(227-20): resumen del plan 20`). Ningun `fix(227-20)`: no hubo rojos de la fase.

## Tarea 1: suite local (numeros)

| Verificacion | Resultado |
| --- | --- |
| Unit de la API (`vitest.config.unit.ts`) | 104 archivos pasaron, 2 fallaron; 3177 tests pasaron, 0 fallaron. Los 2 archivos rojos son `olimpo-notice` y `profile-photo-reencode`, ambos `Cannot find package 'sharp'` (falta conocida, se instala en CI) |
| Vitest de la app (completo) | 266 archivos pasaron, 1 fallo; 5789 tests pasaron, 2 fallaron, ambos de `test/level-display.test.ts` (espera 5 niveles y master trae `kairos`: rojo admitido) |
| `check.sh api` / `app` / `admin` | `api total 5 nuevos 0` / `app total 8 nuevos 0` / `admin total 44 nuevos 0` |
| `pnpm lint:tenant` | codigo de salida 0, `DISCREPANCIAS: 0` (323 accesos cubiertos por exencion) |
| prettier `--check` sobre los `.ts` de la API tocados desde `155752fcf` (67 archivos existentes) | todos con el estilo de prettier |
| eslint sobre los `.ts`/`.vue` tocados desde `155752fcf`: app 65 archivos, admin 5 archivos | codigo de salida 0 en ambos, sin salida |
| `tsc -p tsconfig.test-check.json` (heap 8 GB), filtrado por `test/share/` y `test/sessions/stretch-` | 0 errores en esas rutas (el resto del proyecto trae 669 lineas de errores previos y ajenos; el `tsc` termino, no es un falso 0 por falta de memoria) |

Ningun test de integracion se corrio local.

## Tarea 2: capturas

Script `.docs/tools/capturas-227.cjs`: copia de `capturas-226.cjs` (Chrome de Windows sin ventana, `quasar dev` como proceso hijo en el puerto 9228, `--only=<regex>`, apaga siempre el servidor). Salida en `.docs/capturas-227/` (comparacion en `antes/`). Marco de captura de 390 x 1000 a escala 3 (1170 x 3000) para que los botones no queden bajo la barra de la demo, `pista=0` salvo la captura de la pista.

Cuatro tandas mas una repeticion, todas `OK-apagado`, 0 fallos, todas al primer intento:

1. `^tanda-3-(primero|mes|semana|vuelta)`: 5 capturas.
2. `^tanda-(3-(compartido|pista)|1-|5-)`: 7 capturas.
3. `^tarjeta-`: 9 capturas.
4. `^antes/`: 5 capturas. Mas una repeticion de `antes/medio-1` (ver comparacion).

### Lo que se ve en cada captura (abiertas una por una con la herramienta de lectura)

Tanda (los avisos de hazana y de periodo, con los chips de la demo arriba):

- `tanda-3-primero` (UI-SPEC 1): tres barritas arriba, la primera encendida; «NUEVA HAZANA», moneda de podio con rayos, «Podio de la semana», «LA OLIMPICA», texto «Quedaste 1.o en tu sede por Aura sumada, del 30 de noviembre al 6 de diciembre. Compartila y suma Aura.»; boton «Compartir» claro con ficha «+2» y «Ahora no» debajo, todo entero.
- `tanda-3-mes` (UI-SPEC 2): dos barritas encendidas; pieza «MI MES» 14 sesiones, +75 dominadas, 2 min vertical, 3 min plancha, +300 squats, codigo FRAN-7K2Q; «Tu mes esta listo», «Noviembre de 2026. Ponele una foto tuya, compartila y suma Aura.»; botones enteros.
- `tanda-3-semana`: tres barritas encendidas; pieza «MI SEMANA» 4 sesiones, 15 dominadas, 1 min, 1 min, 75 squats; «Tu semana esta lista», «Del 7 al 13 de diciembre…»; botones enteros.
- `tanda-3-vuelta-semana` (UI-SPEC 3): parada en «Mi semana» con el mes ya compartido (`en=2&compartido=1`); la semana sigue con su boton lleno y «+2» (lo compartido es el mes, el aviso 1).
- `tanda-3-vuelta-mes` (UI-SPEC 3, deslizando atras): «Mi mes» con el boton «Compartir» en contorno y la ficha «✓ sumado»; dos barritas encendidas.
- `tanda-3-compartido-primero`: el podio ya compartido: boton en contorno con «✓ sumado».
- `tanda-3-pista`: igual que `tanda-3-primero`: la pista de deslizar NO se ve en la captura estatica (la demo pone `animate=false`; el amague es una animacion). Anotado como limite de la captura, para el UAT en telefono.
- `tanda-1-semana` (UI-SPEC 4): solo la pieza de la semana, SIN barritas, botones enteros.
- `tanda-1-semana-compartida`: la misma, con boton en contorno y «✓ sumado».
- `tanda-5-primero`: cinco barritas, la primera encendida, podio.
- `tanda-5-mes`: cuatro barritas encendidas, «Mi mes».
- `tanda-5-semana`: cinco barritas encendidas, «Mi semana».

Tarjeta de Agora (seccion «TU RESUMEN» sobre un ENCUENTROS gris de relleno):

- `tarjeta-ambas` (UI-SPEC 5): control SEMANA | MES arriba a la derecha con SEMANA elegida; «MI SEMANA», 4 sesiones, «Del 7 al 13 de diciembre», linea de ejercicios, boton «Compartir» con «+2».
- `tarjeta-ambas-mes`: pestana MES elegida, «MI MES» 14 sesiones, «Noviembre de 2026», ejercicios.
- `tarjeta-ambas-barra` / `tarjeta-ambas-atleta`: igual con otro fondo de cabecera (columnas jonicas); el control y el rotulo «MI SEMANA» se leen bien sobre las dos.
- `tarjeta-mes` (UI-SPEC 6): sin control de pestanas, sin linea de ejercicios, solo «MI MES», 14 sesiones, fecha y «Compartir».
- `tarjeta-compartida` (UI-SPEC 7, regla real): abre en el MES (la semana ya esta compartida), con boton lleno y «+2».
- `tarjeta-compartida-semana` (UI-SPEC 7): semana a la vista, boton en contorno y «Ya sumaste el +2» debajo.
- `tarjeta-nada` (UI-SPEC 8): no se dibuja «TU RESUMEN»; solo ENCUENTROS.
- `tarjeta-ambas-320`: ver defecto 3.

### Comparacion de las piezas viejas (`.docs/capturas-227/comparacion.txt`)

| Captura | Base | Resultado |
| --- | --- | --- |
| `antes/semana-4-anillas` | `capturas-226/antes/semana-4-anillas` | IGUAL (961260 bytes, mismo sha256) |
| `antes/pieza-sesiones-anillas` (hazana) | `capturas-226/pieza-sesiones-anillas` | IGUAL (1012789 bytes) |
| `antes/pieza-podio-anillas` (hazana) | `capturas-226/pieza-podio-anillas` | IGUAL (992095 bytes) |
| `antes/invitacion-anillas` | `capturas-226/antes/invitacion-anillas` | DISTINTA de la de la 226 (878045 vs 878059 bytes; 45 pixeles, maximo 2/255, caja de 8 x 8 px en (216-223, 960-967): el borde del «3» grande). Pero IGUAL pixel a pixel a la base de la 225.1 (`capturas-225.1/invitacion-anillas.png`, 878045 bytes) |
| `antes/medio-1` (ano) | `capturas-226/ano/medio-1` | Primera corrida DISTINTA (44 pixeles, maximo 1/255, caja 256-264 x 896-904); repetida IGUAL (mismo sha256) |

Lectura: nada se movio. La sospecha de la 226 sobre la invitacion queda confirmada: la captura de la 226 era la distinta; la actual coincide con la original de la 225.1. La diferencia de `medio-1` en la primera corrida es ruido de antialiasing de Chrome (ya visto en la 226). Las cinco imagenes se abrieron y se ven sin blanco, sin spinner y sin texto cortado.

## Defectos o observaciones para el plan 21 (no se arreglo nada)

1. **El renglon de ejercicios de la tarjeta parte entre numero y unidad.** En `tarjeta-ambas*` y `tarjeta-compartida-semana` el renglon dice «…+ de 1 / min de planchas…» (corte entre «1» y «min»); en el mes, «+ de / 3 min de plancha». Es legible pero se lee raro; un espacio sin corte entre cifra y unidad lo evitaria.
2. **Pieza de periodo con un bloque oscuro vacio abajo** (unos 200 px bajo «En la app, o envialo a…»). Es el diseno ya existente de las piezas (identico a la semana de la 226 y a la invitacion), no algo nuevo de la 227.
3. **`tarjeta-ambas-320` no es una prueba real de 320 px.** El marco de la demo (`ResumenDemoPage.vue`) mide 390 px fijos y no tiene parametro de ancho (como si tiene `/hazanas-demo?ancho=`); en una ventana de 320 el marco queda recortado, no achicado (se ve el control cortado y la ficha «+2» cortada a la derecha). Para saber como se arma la tarjeta en 320, 360 o 430 hace falta un parametro `ancho` en la demo (cambio de codigo del plan 19, fuera de este plan) o mirarlo en un telefono chico en el UAT.
4. **La pista de deslizar no se ve en una captura estatica** (`tanda-3-pista`): para el UAT en telefono.
5. **El «×» de cerrar queda pegado a la esquina superior izquierda de la pieza** en los avisos de semana y mes (la pieza arranca en x=72/780 y el «×» llega hasta x=72, a la misma altura que el borde superior de la pieza). No se pisan, pero estan a ras. Mirar en el UAT.
6. En `tarjeta-compartida` la ficha «+2» queda unos pixeles mas arriba que en `tarjeta-ambas` (790 contra 796 de 2000). Ruido de composicion de la ficha; no se nota.

Ninguna captura quedo en blanco, con spinner, con texto pisado ni con botones cortados (salvo la 320, ver 3).

## Capturas del UI-SPEC que no se pueden sacar aca

Las capturas 9 (Mi Templo sin «Tus sesiones», arriba y abajo del pliegue), 10 (Admin › Ajustes con el bloque del grupo de prueba y la confirmacion al prender) y 11 (Estiramiento con «Con 5 minutos sumas AURA» y con el tope del mes) necesitan servidor y base (no tienen pantalla de prueba): quedan para el UAT como pasos en staging o telefono.

## Supuestos

- Marco de 390 x 1000 (no 844) para todas las capturas de `/resumen-demo`, como en la 226, para que los botones no queden bajo la barra de la demo.
- Sume capturas que el plan no listaba pero pedia el encargo: `tanda-3-semana`, `tanda-3-compartido-primero`, `tanda-3-pista`, `tanda-1-semana-compartida`, `tanda-5-mes`, `tanda-5-semana`, `tarjeta-ambas-mes`, `tarjeta-ambas-atleta`, `tarjeta-compartida-semana`, `antes/pieza-podio-anillas` y `antes/invitacion-anillas`.
- `antes/pieza-sesiones-anillas` se compara contra `capturas-226/pieza-sesiones-anillas.png` (en la 226 no estaba dentro de `antes/`); `antes/medio-1` contra `capturas-226/ano/medio-1.png`.
- La invitacion se compara tambien contra la base de la 225.1, porque la de la 226 ya estaba marcada como dudosa.

## Desvios

- El plan pedia 15 capturas; se sacaron 26 (las 15 mas 11 de apoyo). Todas las tandas en `OK-apagado`.
- La captura `tarjeta-ambas-320` no cumple su proposito (ver defecto 3); el plan suponia que la demo se adaptaba al ancho.
- No hubo commits de codigo ni arreglos: ningun test de la fase estaba rojo.

## Bugs o sorpresas

Ninguno de codigo. `.planning/STATE.md` sigue modificado en el worktree y no se toco. `git status` limpio salvo ese archivo; `.docs/` no entra al repo.

## Self-Check: PASSED

- 26 PNG + `comparacion.txt` en `.docs/capturas-227/` y el script en `.docs/tools/capturas-227.cjs` (ignorados por git); las capturas de la 225, 225.1 y 226 no se tocaron.
