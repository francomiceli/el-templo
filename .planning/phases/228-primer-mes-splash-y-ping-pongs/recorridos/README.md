# Recorridos de las 13 puertas (fase 228)

Sirve para ver, antes y después de cada push de la fase, que las 13 puertas de entrada (`228-PUERTAS.md`) terminan donde tienen que terminar en la app REAL (`quasar dev`, 390×844) con la API simulada por puerta. No va al CI (F-05) y no agrega dependencias: usa `~/tools/playwright` (fuera del repo) o el Chrome de Windows.

Comando (primer plano, un solo comando; unos 6 min):

    cd /home/franco/projects/et-primer-mes && mkdir -p .docs/capturas-228/puertas-hoy && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs 2>&1 | tee .docs/capturas-228/puertas-hoy/corrida.log

El motor se detecta solo (`browser.cjs`: A Chrome de WSL, A2 Playwright por CDP, B Chrome de Windows sin ventana). Anda B; A y A2 fallan (detalle en `../228-NAVEGADOR.md`). Si no anda ninguno: no instalar nada, el resultado queda «no corrido: falta Chrome» y la cadena sigue.

Variantes nuevas: 228-20 (escenario de clases) agrega entradas a `puertas.cjs` (id, escenario, pasos, espera) sin tocar el corredor.

## Después del cambio de la entrada (228-18)

`puertas.cjs` recorre las MISMAS 25 variantes de las puertas contra la API simulada en tres escenarios, más las variantes nuevas del splash y los casos de falla. Cada escenario es lo que contesta la API simulada (`api-simulada.cjs`) y lo que se espera de cada puerta vive en `puertas-esperado.cjs` (`ESPERADO_DESPUES`, copiado de la tabla del 228-16 y afinado con lo que el código hace de verdad):

| Escenario | API simulada | Qué se espera |
|---|---|---|
| `apagada` | `camino: { mode: 'viejo', on: false }` (módulo apagado o alumno actual) | EXACTAMENTE lo del «antes» (`228-RECORRIDOS-ANTES.md`) |
| `api-vieja` (alias `hoy`) | sin la clave `camino` y 404 en `/members/camino/*` | lo del «antes», salvo que un alumno sin la marca vieja entra a Mi Templo y no al cuestionario (cambio por diseño, 228-16) |
| `encendida` | `camino: { mode: 'nuevo', splashPending: true, on: true }` (un alumno con la marca vieja recibe `viejo`) | splash para el alumno nuevo que entra; deep links y magic link sin splash; nunca el cuestionario |

Comandos (primer plano; cada pasada de unas 25 variantes tarda unos 6 min; el harness la pasa a segundo plano a los 180 s: se lee el log, termina con `OK-apagado`):

    cd /home/franco/projects/et-primer-mes && mkdir -p .docs/capturas-228/puertas-despues && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs --escenario=apagada 2>&1 | tee .docs/capturas-228/puertas-despues/corrida-apagada.log

- `--escenario=hoy|api-vieja|apagada|encendida|todos` (separados por coma sirve; `todos` = api-vieja, apagada y encendida: son unos 20 min, partirlo en corridas de menos de 590 s).
- `--fallas` suma 14 casos de falla (con sus nombres: F2 API cortada, F5 splash/shown 500, F6 Saltear con pasos en 500, F7 eventos, F8 toda `/members/camino/*` en 500, rara o lenta, F9 `camino` con forma rara, F10 el chunk del splash no carga).
- `--only=N01,N05,F10` (prefijos de id, también sirve para elegir las variantes nuevas: `N` = splash y camino nuevo, `F` = fallas).
- Salidas en `.docs/capturas-228/puertas-despues/` (ignorado por git): `<id>-<escenario>.png`, `resultado-<escenarios>.json` (ruta final, rutas visitadas, pedidos de la app, medida de los botones) y `resultado-<escenarios>.md` (tabla `variante | escenario | llegó a | esperado | «antes» | coincide | resultado`). Sale con código 1 si hay una FALLA. Se corre a mano antes de cada push de la fase.
- Lo que se afirma de cada variante: ruta final, rutas por las que pasó (`pasa`) y por las que nunca puede pasar (`nunca`, p. ej. `/onboarding`), textos, cantidad de pedidos a la API (`splash/shown` una vez, `steps/1/complete` una vez...), que la app mande `camino=2` en `/auth/me`, login y canje, que los botones «Saltear», «Reservá tu clase» y «Entrar a la app» estén dentro de 390x844, sin nada encima (`elementFromPoint`) y con el texto entero, y que salir de una pantalla con la API lenta no espere a la API (`rapidoMs`).
- El caso F10 pasa por `proxy-app.cjs` (puerto 9231), un proxy delante de `quasar dev` que corta el pedido del módulo `CaminoPlayerPage.vue` y cuenta las cargas del documento `/bienvenida` y de `/mi-templo`. Lecciones: el puerto 9230 no era alcanzable desde el Chrome de Windows (el probe se quedaba sin pedidos), y un puerto recién abierto tarda unos segundos en verse desde Windows (reenvío de localhost de WSL): por eso `puertas.cjs` espera 4 s después de crear el proxy. Sin eso Chrome sale en 4 s sin resultado.
- Las puertas son 25 variantes (no 24): `228-RECORRIDOS-ANTES.md` contó mal en el encabezado; su tabla y `resultado.json` tienen las 25.
- `/onboarding` como primera ruta visitada: si el guion ABRE esa URL (puerta 12), figura en `visitadas` aunque el router la reemplace antes de dibujar nada; por eso en 12 no se afirma `nunca /onboarding`.
- Las variantes del `--escenario` que no son del escenario (`N06b` solo en `apagada`, `N06c` solo en `api-vieja`) se agregan solas.

Salidas en `.docs/capturas-228/` (ignorado por git). No se automatiza el reinicio nativo de Android ni la app vieja de las tiendas.

Resultado de HOY (16-12, antes del cambio): 24 de 24 variantes coinciden con `228-PUERTAS.md`. Tabla completa, errores del guion corregidos y lo no automatizable: `../228-RECORRIDOS-ANTES.md`.

Subconjunto: `--only=07,10-,13a` (prefijos de id). El resultado queda en `.docs/capturas-228/puertas-hoy/resultado.json` (ruta final y pedidos de cada variante) con una captura por variante.

Lo que no se automatiza: el reinicio nativo de Android (puerta 12), el toque de notificación y `appUrlOpen` (13), la app vieja de las tiendas (11).

## Capturas del reproductor (228-14)

Comparan las 51 capturas aprobadas de los sketches 063 a 069 (47 pantallas y sus estados) con la ruta de desarrollo `/dev/camino/:step` de la app real, a 390x844 escala 1. Se corren a mano antes de cada push de la fase (no van al CI).

Comandos (primer plano; el motor B tarda unos 45 s por sketch):

    cd /home/franco/projects/et-primer-mes && node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas.cjs [--only=063] [--lote=6]
    cd /home/franco/projects/et-primer-mes && node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/comparar.cjs [--only=063]

- `capturas.cjs` levanta `quasar dev` y una API simulada (misma `responder()` de `api-simulada.cjs`, `onboardingCompleted: true`: da la sesión que pide `camino-dev`, sin tocar el guard ni `authAgnosticRoutes`), arma una página auxiliar TEMPORAL (`el-templo-app/public/__capturas-228.html`, se borra en el `finally`, nunca se commitea) con una grilla de iframes de 390x844, saca UN PNG con el Chrome de Windows sin ventana y lo recorta. Termina con `OK-apagado`. Con `--only=063` el log se agrega al final de `capturas.log`.
- Lección del motor B: el servidor de la API simulada y el Chrome NO pueden estar en el mismo proceso con `execFileSync` (congela el servidor y la app nunca recibe `/auth/me`: así quedó sin resultado el guion de 228-02). `capturas.cjs` usa `execFile` asíncrono y la página devuelve su resultado con un POST a la API simulada, sin `--dump-dom`.
- `comparar.cjs` mide en Node (`png.cjs`, solo `node:zlib`, sin dependencias). Un píxel difiere si `max(|dR|,|dG|,|dB|) > 24`; % dif = difieren / (390 x 844) x 100. `<= 2,5` igual, `<= 6` revisar, `> 6` distinta; además el % por franja de 1/8 de alto. Antes de capturar se inyecta `animation: none` solo en `.ring` y se esperan fuentes, imágenes de fondo y de `<img>` y 2 rAF (tope 10 s).
- Salidas en `.docs/capturas-228/camino/` (ignorado por git): `<sketch>/<archivo>.png`, `<archivo>-lado-a-lado.png` (aprobada | app | diferencias en magenta, con una banda arriba: verde igual, ámbar revisar, rojo distinta), `resumen.tsv`, `capturas.log`.
- Sin navegador: `capturas.cjs` imprime `NO-CORRIDO: falta Chrome (...)` y sale con 3 sin arrancar nada. No se instala nada.

## Capturas de El método y de Ágora dentro del layout (228-28)

Las pantallas que viven dentro del layout de la app (con su encabezado y su barra de abajo) se capturan a 390x844 con el motor B. `capturas-grilla.cjs` es el motor común (página auxiliar temporal con una sesión de mentira y una grilla de iframes, un PNG de Chrome recortado por pantalla, `OK-apagado` al final); las pantallas y escenarios de cada script están al principio de su archivo. Primer plano, timeout 600000, tarda unos 5 min el de El método y unos 3 el de Ágora (el harness los pasa a segundo plano a los 180 s: se lee el resultado al terminar). Las capturas NO se commitean.

    cd /home/franco/projects/et-primer-mes && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-metodo.cjs [--solo=normal|error|apagado] [--rutas=5] [--formatos=5] [--paso=640]
    cd /home/franco/projects/et-primer-mes && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/capturas-agora.cjs

- El método → `.docs/capturas-228/metodo/`: `portada`, `portada-abajo`, `capitulo-N-inicio`, `capitulo-N-cierre`, `rutas-N`, `formatos-N`, `rutas-error`, `formatos-error`, `portada-apagado`, más `medidas.json` (rectángulos del encabezado, la barra de abajo, el botón Volver y los links del cierre, medidos en el iframe) y `capturas.log`.
- Ágora → `.docs/capturas-228/agora-encuentros/`: `con-encuentros-{1,2,3,completa}` y `sin-encuentros-{1,2,3,completa}` (la API simulada responde un encuentro a futuro o la lista vacía).
- La API simulada suma el catálogo de El método (`GET /members/camino/catalog`, armado por `catalogo-simulado.cjs` con las 31 rutas de `228-DATOS-PROD.md` y las líneas de la migración 0393; falla `fallas.catalogo: 500 | 'raro' | 'vacio'`), el perfil `camino: 'viejo-encendido'` (alumno actual con el primer mes encendido: ve El método nuevo) y Ágora (`agora-simulada.cjs`: encuentros, Olimpo y «Tu resumen»; `encuentros: 'con' | 'sin' | 500`, `share: 'ambas' | 'nada'`; fechas siempre relativas a hoy).
- Defecto de Chrome headless: si el iframe queda pegado al borde de abajo de la ventana, no pinta la barra de abajo del layout (`position: fixed`) en el PNG aunque esté en el DOM (pasó con `formatos-5` y `portada-apagado`). `capturas-grilla.cjs` deja 200 px libres debajo de la última fila y, además, mide el color de la barra en cada PNG: si no está pintada, la pantalla cuenta como falla y se reintenta (tope de 3).
- La sesión de mentira es un JWT (el boot de la app lo decodifica; con un token cualquiera la ruta con sesión desloguea).
