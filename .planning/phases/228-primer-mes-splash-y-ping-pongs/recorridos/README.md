# Recorridos de las 13 puertas (fase 228)

Sirve para ver, antes y después de cada push de la fase, que las 13 puertas de entrada (`228-PUERTAS.md`) terminan donde tienen que terminar en la app REAL (`quasar dev`, 390×844) con la API simulada por puerta. No va al CI (F-05) y no agrega dependencias: usa `~/tools/playwright` (fuera del repo) o el Chrome de Windows.

Comando (primer plano, un solo comando):

    cd /home/franco/projects/et-primer-mes && timeout 600 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs 2>&1 | tee .docs/capturas-228/puertas-hoy/corrida.log

El motor se detecta solo (`browser.cjs`: A Chrome de WSL, A2 Playwright por CDP, B Chrome de Windows sin ventana). El 15-12 anduvo B; A y A2 fallaron (detalle en `../228-NAVEGADOR.md`). Si no anda ninguno: no instalar nada, el resultado queda «no corrido: falta Chrome» y la cadena sigue.

Variantes nuevas: 228-18 (encendido/apagado) y 228-20 (escenario de clases) agregan entradas a `PUERTAS` en `puertas.cjs` (id, escenario, pasos, espera) sin tocar el corredor.

Salidas en `.docs/capturas-228/` (ignorado por git). No se automatiza el reinicio nativo de Android ni la app vieja de las tiendas.

| Puerta | Test que la fija | Resultado de HOY (15-12) |
|---|---|---|
| 01 Registro propio | A | falla del script (motor B sin resultado), no es hallazgo de la app |
| 02 Login (a, b, c) | A | falla del script (igual) |
| 03 Alta por recepción | A | falla del script (igual) |
| 04 Magic link (a, b, c) | P / D | no corrido |
| 05 Sesión de prueba | A | no corrido |
| 06 Wellhub | A | no corrido |
| 07 Invitación | P | no corrido |
| 08 Reinstalar | R | no corrido |
| 09 Sesión vencida (a, b, c) | R | no corrido |
| 10 Arranque con mala red (6 variantes) | R | no corrido |
| 11 App vieja / cuestionario sin salida | P | no corrido |
| 12 Android reinicia (solo recarga) | D | no corrido |
| 13 Notificación o link (a, b) | D | no corrido |

Estado: el guion de motor B (página auxiliar `__recorridos-228.html` con iframe) devolvió «sin resultado» en las primeras 5 variantes; hay que depurarlo antes de usar los resultados. Hasta entonces: no corrido (ver SUMMARY). Si el motor es ninguno: no corrido: falta Chrome.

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
