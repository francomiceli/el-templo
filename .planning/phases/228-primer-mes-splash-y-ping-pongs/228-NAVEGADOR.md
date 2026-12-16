Motor: B

# 228 — Navegador para las capturas y los recorridos (medido el 15-12)

Detección automática: `node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/browser.cjs` (prueba A, A2 y B en orden y corta en el primero que anda).

| Motor | Qué es | Resultado el 15-12 |
|---|---|---|
| A | Chrome de WSL + `playwright-core` (`channel: 'chrome'`, `chromiumSandbox: true`) | NO anda: `browserType.launch: Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome` |
| A2 | Playwright por CDP contra el Chrome de Windows sin ventana | NO anda: `browserType.connectOverCDP: connect ECONNREFUSED 127.0.0.1:<puerto>` (WSL2 no llega al 127.0.0.1 de Windows, o el Chrome no abrió el puerto) |
| B | Chrome de Windows sin ventana (`--headless=new`, `--screenshot`, lanzado con `execFile` ASÍNCRONO), con página auxiliar temporal con iframe de 390 px que devuelve su resultado con un POST | ANDA. Recorridos de las 13 puertas: 24 de 24 variantes corridas el 16-12 (`228-RECORRIDOS-ANTES.md`); capturas del reproductor (228-14) |

## Cómo se lanza

- Detectar y recorrer las 13 puertas (unos 6 min; el harness lo pasa a segundo plano a los 180 s, se lee `corrida.log`): `cd /home/franco/projects/et-primer-mes && mkdir -p .docs/capturas-228/puertas-hoy && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs 2>&1 | tee .docs/capturas-228/puertas-hoy/corrida.log` (subconjunto: `--only=07,10-,13a`)
- Capturar con B sin congelar el servidor: `correrChromeAsync(url, { screenshot, tamano, topeMs })` (asíncrona; es la que usan `puertas.cjs` y `capturas.cjs`). Para una URL suelta sin servidor propio sirve `correrChromeSinVentana(url, { dumpDom, screenshot, tamano })` (síncrona), ambas exportadas por `recorridos/browser.cjs` (perfil propio en `.docs/capturas-228/chrome-profile`, pasado con `wslpath -w`). La ventana de Windows no baja de unos 500 px: el ancho de 390 lo da un iframe de una página auxiliar del mismo origen.
- El script levanta `quasar dev` (puerto 9228, con `0.0.0.0` en motor B porque Chrome de Windows tiene que llegar) y la API simulada (puerto 9229).

## Método que funcionó (y por qué fallaba antes)

- El guion de 228-02 no devolvía resultado porque el servidor de la API simulada y el `execFileSync` que lanza Chrome vivían en el mismo proceso: `execFileSync` congela el bucle de eventos, el servidor no respondía y la app nunca recibía `/auth/me`. Con `execFile` asíncrono anda.
- La página auxiliar (iframe de 390x844 del mismo origen) limpia el `localStorage`, deja la sesión de la puerta, ejecuta los pasos (ir, escribir, tocar, recargar, esperar ruta) y devuelve `{ruta, texto}` con un `POST /api/__resultado` a la API simulada. Una imagen `/api/__lento` frena el fin de carga hasta que el resultado está; `--timeout` fuerza la captura si no.
- La sesión de mentira es un JWT con `userId`, `email`, `role` y `exp` (el boot optimista de la app decodifica los claims; con un token cualquiera, `/me` con 5xx desloguea).
- La invitación pendiente la deja la app al abrir `/login?invitacion=CODE`; el destino pendiente de notificaciones y `appUrlOpen` es solo nativo.

## Cómo se apaga

- El servidor de la app lo apaga `detenerApp()` (`kill(-pid)` y comprobación del puerto): la última línea de la salida es `OK-apagado` o `ERROR-apagado`.
- Chrome huérfano: `cerrarHuerfanos()` cierra SOLO los `chrome.exe` cuya línea de comando contiene la carpeta de perfil (PowerShell `Get-CimInstance Win32_Process`); nunca todos los Chrome.
- La página auxiliar `el-templo-app/public/__recorridos-228.html` se crea y se borra en el mismo `finally`. Nunca se commitea.

## Si dice `ninguno`

No instalar nada, anotar `no corrido: falta Chrome` y seguir.
