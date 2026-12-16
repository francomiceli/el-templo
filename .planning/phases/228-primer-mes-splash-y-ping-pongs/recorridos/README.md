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
