Motor: B

# 228 — Navegador para las capturas y los recorridos (medido el 15-12)

Detección automática: `node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/browser.cjs` (prueba A, A2 y B en orden y corta en el primero que anda).

| Motor | Qué es | Resultado el 15-12 |
|---|---|---|
| A | Chrome de WSL + `playwright-core` (`channel: 'chrome'`, `chromiumSandbox: true`) | NO anda: `browserType.launch: Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome` |
| A2 | Playwright por CDP contra el Chrome de Windows sin ventana | NO anda: `browserType.connectOverCDP: connect ECONNREFUSED 127.0.0.1:<puerto>` (WSL2 no llega al 127.0.0.1 de Windows, o el Chrome no abrió el puerto) |
| B | Chrome de Windows sin ventana (`--headless=new --dump-dom`, sin `--virtual-time-budget`), con página auxiliar temporal con iframe de 390 px | ANDA (devolvió el HTML del `data:` de prueba) |

## Cómo se lanza

- Detectar y recorrer las 13 puertas: `cd /home/franco/projects/et-primer-mes && timeout 600 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs 2>&1 | tee .docs/capturas-228/puertas-hoy/corrida.log`
- Capturar una URL suelta con B: `correrChromeSinVentana(url, { dumpDom, screenshot, tamano })` exportada por `recorridos/browser.cjs` (perfil propio en `.docs/capturas-228/chrome-profile`, pasado con `wslpath -w`). La ventana de Windows no baja de unos 500 px: el ancho de 390 lo da un iframe de una página auxiliar del mismo origen.
- El script levanta `quasar dev` (puerto 9228, con `0.0.0.0` en motor B porque Chrome de Windows tiene que llegar) y la API simulada (puerto 9229).

## Cómo se apaga

- El servidor de la app lo apaga `detenerApp()` (`kill(-pid)` y comprobación del puerto): la última línea de la salida es `OK-apagado` o `ERROR-apagado`.
- Chrome huérfano: `cerrarHuerfanos()` cierra SOLO los `chrome.exe` cuya línea de comando contiene la carpeta de perfil (PowerShell `Get-CimInstance Win32_Process`); nunca todos los Chrome.
- La página auxiliar `el-templo-app/public/__recorridos-228.html` se crea y se borra en el mismo `finally`. Nunca se commitea.

## Si dice `ninguno`

No instalar nada, anotar `no corrido: falta Chrome` y seguir.
