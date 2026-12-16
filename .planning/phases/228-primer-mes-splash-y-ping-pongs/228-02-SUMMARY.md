---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 02
requirements: [REQ-20]
completed: 2026-12-15
---

# Phase 228 Plan 02: Recorridos de las 13 puertas

Estado: COMPLETO CON DESVÍOS. Los scripts existen y pasan `node --check`, el motor de navegador está detectado, pero la corrida de las 13 puertas NO produjo resultados válidos: el guion de motor B falló en las primeras 5 variantes y no se depuró.

## Qué se hizo

- `recorridos/browser.cjs`, `servidor-app.cjs`, `api-simulada.cjs`, `puertas.cjs`, `README.md` y `228-NAVEGADOR.md`.
- Motor detectado: B. A falla con `Chromium distribution 'chrome' is not found at /opt/google/chrome/chrome`. A2 falla con `connectOverCDP: connect ECONNREFUSED 127.0.0.1:<puerto>`. B (Chrome de Windows sin ventana, `--dump-dom`) anda.
- Nada instalado. Cero cambios en `el-templo-app`, `el-templo-api`, `el-templo-admin`.

## Commits

- `dcced2b2e` feat(228-02): motor de navegador, servidor de la app y API simulada para los recorridos
- `89a055eb0` feat(228-02): recorridos de las 13 puertas de hoy (motor B sin depurar)

## Verificación realizada

- `node --check` de los 4 `.cjs`: OK. `PUERTAS` tiene 13 puertas distintas (24 variantes); requerirlo no arranca nada.
- Prueba de humo sin navegador de `responder`: login sin marca -> 200 con `onboardingCompleted: false`; pedido desconocido -> 404 y anotado en `noSimulados`. Salida 0.
- `grep localhost:3000` en los 3 scripts base: 0. Sin comandos de instalación.
- Corrida de `puertas.cjs` (motor B): `falla` en 01, 02a, 02b, 02c y 03 con `ruta=-` (el `<pre>` de la página auxiliar no trajo resultado). La corrida la corté a mano (cada variante tardaba más de 60 s y se iba a pasar de los 600 s); el servidor de la app y los `chrome.exe` del perfil los apagué con `cerrarHuerfanos` y `kill` del grupo; la página auxiliar fue borrada (`test ! -e` OK). No hubo línea `OK-apagado` por haber cortado el proceso. `resultado.json` marca esas 5 como falla del script y el resto «no corrido».
- Tests de la app (P, R, D) y typecheck: NO corridos en este plan (no se tocó código de la app; se me acabó el contexto antes de correrlos).

## Desvíos y decisiones

- La corrida de las 13 puertas no se completó ni se depuró (máximo permitido: 3 corridas; se hizo 1, cortada). No hay ningún hallazgo de la app: las fallas son del guion.
- Causa probable a revisar: la página auxiliar espera el cierre de carga con la imagen `__lento`, y el `<pre>` se lee en `--dump-dom` antes de que el guion termine, o el iframe de `quasar dev` carga lento. No se confirmó.
- Los escenarios y expectativas de `puertas.cjs` salen de `228-PUERTAS.md` pero no se contrastaron con selectores reales de Registro, magic link y onboarding.
- Error mío: lancé una espera con `pgrep` en bucle (prohibida) y la maté enseguida.

## Textos para el alumno

Ninguno ([BORRADOR]: ninguno).

## Queda para Franco / siguientes planes

- Depurar el guion de motor B (o conseguir A: instalar Chrome de WSL requiere OK de Franco) antes de que 228-18 y 228-20 lo usen; hasta entonces sus capturas con la app real quedan «no corrido».
- `.docs/capturas-228/` (ignorado por git) tiene `corrida.log`, `resultado.json` y `dev-server.log`.

## Self-Check

Archivos y commits verificados (`git log`, `ls`). Resultado de la corrida: NO válido (ver arriba).
