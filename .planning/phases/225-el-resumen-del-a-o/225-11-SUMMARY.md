---
phase: 225-el-resumen-del-a-o
plan: 11
subsystem: app/share
tags: [share, year-summary, demo, screenshots]
requires: [225-09, 225-10]
provides:
  - ruta /mi-2026-demo (solo desarrollo, sin sesión) con alumnos de mentira
  - script repetible de capturas con el Chrome de Windows sin ventana
  - capturas reales de las tarjetas y de las pantallas en .docs/capturas-225/
affects: [225-12]
key-files:
  created:
    - el-templo-app/src/modules/share/demo-year.ts
    - el-templo-app/src/pages/Mi2026DemoPage.vue
    - el-templo-app/src/modules/share/__tests__/demo-year-source.test.ts
    - .docs/tools/capturas-225.cjs (ignorado por git)
    - .docs/capturas-225/ (ignorado por git)
  modified:
    - el-templo-app/src/router/routes.ts
    - el-templo-app/src/router/guards.ts
metrics:
  tasks: 2
  files: 5
  tests: 19
---

# Phase 225 Plan 11: capturas reales del resumen del año Summary

Hay una página de ejemplo solo de desarrollo (`/mi-2026-demo`) con alumnos de mentira y un script que levanta `quasar dev` como proceso hijo, saca 35 capturas con el Chrome de Windows sin ventana y apaga el servidor (`OK-apagado`). Se miraron todas con Read; lo observado está abajo.

## Qué se hizo

- `demo-year.ts` (DATOS DE MENTIRA): siete casos con la forma de la API: `medio` (36 sesiones, hora 7:00, D-28: `earlyLate` null), `antiguo` (91, 19:00, tarjeta 2 con TRES datos), `justo` (12, sin tarjetas 2 y 4), `una-cifra` (10, tarjeta 2 con UN dato), `tres-cifras` (142, hora 18:30, Aura 987), `franja` (hero «NOCHE»), `bienvenida` (9 sesiones). Invitaciones: `FRAN-7K2Q`, `ALEJANDRA-7K2Q` (largo) y sin código; `@eltemplomdp`, 3 accesos.
- `Mi2026DemoPage.vue`: lee de la URL `caso`, `codigo` (normal, largo, sin; también 1 y 0), `vista` (`tarjetas`, `app`, `aviso`), `tarjeta`, `paso`, `hechas`. En `tarjetas` compone con `composeYearCard` (deja `<img data-card>` y `window.__yearCards`); en `app` monta la `Mi2026Page` REAL dentro de un marco de 390x844; en `aviso` monta el `SharePieceSplash` real. Para `app` y `aviso` instala un adaptador de axios de mentira que contesta `GET /members/share/year`, `GET /members/share/context` y `POST /members/share/events` y devuelve 404 al resto (se restaura al salir).
- `routes.ts`: ruta `mi-2026-demo` fuera del layout, dentro de `...(import.meta.env.DEV ? [...] : [])`. `guards.ts`: el nombre entra en `authAgnosticRoutes` (la ruta no existe en producción, así que listarlo no abre nada).
- `capturas-225.cjs`: spawn de `quasar dev -p 9225` (grupo propio, `BROWSER=none`), espera el puerto con tope de 240 s, una invocación de `chrome.exe --headless=new` por captura, reintenta hasta 3 veces si la imagen quedó a medio componer, mata el grupo del servidor en `finally` y en SIGTERM/SIGINT, espera su `exit`, comprueba que el puerto no responde e imprime `OK-apagado`.

## Cómo correrlo de nuevo

```
cd /home/franco/projects/et-compartir-logros
timeout 900 node .docs/tools/capturas-225.cjs 2>&1 | tee .docs/capturas-225/capturas.log
node .docs/tools/capturas-225.cjs '--only=^antiguo-2'   # solo algunas (regex sobre el nombre)
```

Una corrida completa tarda unos 12 minutos (el plan decía `timeout 600`: con 45 capturas y reintentos queda justo, usé 900).

## Capturas y lo observado

Tarjetas (1080x1920, PNG de lo que sale del compositor; carpeta `.docs/capturas-225/`). En TODAS la franja oscura ocupa de y 1347 a 1920 y el contenido de la franja termina cerca de y 1550: los últimos ~370 px son oscuros y vacíos (es el diseño del plan 07; queda libre para la interfaz de Instagram, pero se ve vacío).

- `medio-1`: 36 sesiones, dos datos, sin superposición; franja con `FRAN-7K2Q` + «3 SESIONES GRATIS DE PRUEBA» sin pisarse.
- `medio-2` («Mi momento», hero 7:00, 2 datos: 14 sesiones a las 7 · Miércoles): sin superposición, ocupa hasta y ~1300. La mitad de la fila queda vacía. El `:` del hero toca el 7 y el 0.
- `medio-3` («7 MESES», «Mayo 2026», «1 / sedes: Moreno»): sin superposición. Con UNA sede el dato dice «1 — sedes: Moreno» (plural con singular). Es dato de mentira: si la API manda `branches` con una sola sede, la tarjeta lo dice así.
- `medio-4` (✦229 + 4 datos): cabe todo; los dos últimos datos llevan ✦ y no pisan la franja (bordes en y ~1295). Los tres dígitos del hero se tocan: el segundo 2 y el 9 se fusionan.
- `medio-5`: 36 sesiones + 4 datos en fila (23, 7:00, 7, ✦229); sin superposición. Sin sobretítulo, el título sube.
- `antiguo-1`: 91 sesiones; el 9 y el 1 se tocan. Sin otros problemas.
- `antiguo-2` («Mi momento» con TRES datos: 23 sesiones a las 19 · Jueves · 58 sesiones desde las 20): el último dato («sesiones desde / las 20», dos renglones) termina en y ~1285 y la franja empieza en 1347: NO la pisa (holgura de ~60 px). Hero `19:00` (5 caracteres) cabe con holgura; el 1 y el 9 se tocan y los dos 0 también.
- `antiguo-3` («3 AÑOS», «Nov 2023», «2 / sedes: Moreno y Juan B. Justo»): la etiqueta de sedes parte en dos renglones; sin superposición.
- `antiguo-4` (✦461): igual que medio-4; en el hero el 4, el 6 y el 1 se tocan.
- `antiguo-5`: cuatro datos incluido `19:00` y ✦461 sin pisarse.
- `justo-1`, `justo-3` («2 MESES», «Oct 2026», «1 / sedes: Constitución»), `justo-5` (12 sesiones, 3 datos, el 1 y el 2 del hero se tocan): bien. No hay `justo-2` ni `justo-4`.
- `una-cifra-1` (10 sesiones), `una-cifra-2` («Mi momento» con UN dato: 8:30 + «3 sesiones a las 8:30»; el `:` casi se come con el 3), `una-cifra-4` (✦4 sin datos chicos: la tarjeta queda con un hueco grande entre el hero y la franja pero sin errores).
- `tres-cifras-1` (142: el 4 y el 2 se tocan), `tres-cifras-2` (`18:30`, 5 caracteres, 2 datos: «sesiones a las 18:30» cabe), `tres-cifras-4` (987 y datos de 3 cifras «118», «105», «132»: caben, sin pisar la franja).
- `franja-2` (hero «NOCHE», 3 datos con `earlyLate` «30 sesiones desde las 20», renglones de etiqueta en dos líneas): sin superposición.
- `bienvenida` (título de dos renglones, «3 semanas en El Templo» en dos renglones, sin número): bien; mucho aire entre el dato y la franja.
- Sin código (`medio-1-sin-codigo`, `antiguo-2-sin-codigo`, `bienvenida-sin-codigo`): franja «ESCRIBÍ A / @eltemplomdp / Y vení a probar El Templo» + «1 SESIÓN GRATIS DE PRUEBA». Texto correcto, sin cortes. En `antiguo-2-sin-codigo` el tercer dato sigue sin pisar la franja.
- Código largo (`medio-1-codigo-largo`, `antiguo-2-codigo-largo`, `antiguo-5-codigo-largo`): `ALEJANDRA-7K2Q` se achica (se ve a unos 50 px contra 81 del normal) y entra sin tocar «3 SESIONES GRATIS»; queda legible aunque bastante más chico que `FRAN-7K2Q`.

Pantallas (390x844 a escala 3, 1170x2532, dentro de un marco; el aviso 500x844):

- `app-presentacion`: crema con relieve, logo, «TU 2026 EN EL TEMPLO», título de tres renglones, texto con «Clase a clase» (D-27), botón «Ver mi 2026» y renglón «5 tarjetas · compartí la que más te guste y sumá ✦2 de Aura». Barras de avance arriba (la primera marcada) y «×». El renglón inferior queda a ~20 px del borde.
- `app-tarjeta` (tarjeta 1): barra con «✦ 0 / 10», cinco fichas «+2» (la primera con aro), «Mi entrenamiento · 1 de 5», interruptor «Con mi código», botón «Compartir» con el chip «✦ +2» y pie «Cada tarjeta suma ✦2…». Todo a la vista. La tarjeta se ve completa entre las flechas.
- `app-tarjeta-momento` (antiguo, tarjeta 2): igual con las fichas y el interruptor; el contenido de la tarjeta se lee bien en chico.
- `app-tarjeta-compartida` (`hechas=1,2`, estado «ya cobrada», NO el momento dorado de acabar de compartir, que necesita un gesto): contador «✦ 4 / 10», fichas 1 y 2 con «✓», botón «Compartir de nuevo», pie «Con esta tarjeta ya sumaste ✦2. Te quedan ✦6 en las otras.», sin chip.
- `app-tarjeta-sin-codigo`: tarjeta con la franja «ESCRIBÍ A @eltemplomdp»; con el código null el interruptor desaparece (esperado: `hasCode` es falso).
- `app-cierre`: oscuro, siete barras llenas, «HACIA EL 2027 / Que el 2027 nos encuentre entrenando.», botón «Compartir mi 2026» y «Volver a Mi Templo». Bien.
- `app-bienvenida`: «Mi camino recién empieza», «Todavía no llegás a las 10 sesiones del resumen», interruptor, «Invitar a entrenar» y el pie de la bienvenida; sin fichas, contador ni flechas.
- `app-aviso-presentacion`: la presentación dentro del aviso real (`SharePieceSplash`, diálogo a pantalla completa a 500 px de ancho): igual que `app-presentacion` pero con «Este 2026 lograste más / de lo que creés.» en dos renglones, texto, barras de avance, «×» y «Ver mi 2026» con el renglón «5 tarjetas · compartí la que más te guste y sumá ✦2 de Aura». Sin cortes. La primera versión de la demo salía en negro porque su fondo (z-index 9000) tapaba el diálogo de Quasar (6000): se arregló en la demo (`yd--bare`).

Hallazgos visuales (no se arreglaron, es diseño):

1. En la pantalla de tarjetas el marco de la imagen es MÁS ALTO que 9:16 (alto 100% con ancho máximo) y la tarjeta queda con franjas oscuras arriba y abajo dentro del marco (se ve en `app-tarjeta`, más marcado en `app-bienvenida` y `app-tarjeta-sin-codigo`, donde no hay fichas y el marco crece). La tarjeta no llena su marco y cambia de tamaño entre tarjetas con y sin fichas o interruptor.
2. Los números del hero van con espaciado negativo y los dígitos se tocan o se fusionan (`229`, `461`, `142`, `91`, `12`, y el `:` de `7:00`, `8:30`, `18:30`). Es legible, pero se ve apretado.
3. Los ~370 px inferiores de las tarjetas son franja oscura vacía.

## Verificación

| Chequeo | Resultado |
|---|---|
| `vitest run demo-year-source.test.ts` | 19 de 19 |
| `vitest run use-year-2026.test.ts` | 29 de 29 (sin cambios) |
| `vitest run src/modules/share src/modules/progression/pages/__tests__ test/router-guard.test.ts` | 29 archivos, 539 tests en verde |
| `eslint` de los archivos tocados | limpio |
| `check.sh app` | `app total 8 nuevos 0` (ver desvío 2) |
| `grep demo-year` fuera de la página, tests y router | vacío |
| Script de capturas | última línea `OK-apagado`, servidor apagado y puerto cerrado |
| API, `lint:tenant`, conteos | no tocados |

## Supuestos

1. Las capturas de tarjetas son PNG (no JPEG): Chrome solo saca PNG con `--screenshot` y en WSL no hay PIL para convertir. Se llaman `medio-1.png`, etc. (el plan decía `.jpg`).
2. «Compartida» muestra el estado «Aura ya cobrada» (`hechas=1,2`), no el instante dorado de recién compartido (necesita tocar el botón).
3. Los casos de mentira respetan D-28 (hora temprana sin `earlyLate`).

## Desvíos del plan

1. `useYear2026.ts` NO se tocó (el plan sugería un parámetro `deps`): la página de ejemplo contesta los pedidos con un adaptador de axios, así se ve la pantalla y el composable reales sin cambios.
2. `routes.ts` ahora empieza con `/// <reference types="vite/client" />`: el tsconfig de la app no trae los tipos de Vite, y cada `import.meta.env` nuevo sumaba un error de tipos a `check.sh`. Con la referencia desaparecen también los errores que ya había por lo mismo (la base de 21 bajó a 8 sin errores nuevos). Una línea, sin efecto en el build.
3. `guards.ts` (no estaba en `files_modified`): el nombre `mi-2026-demo` en `authAgnosticRoutes` hace que la demo no pida sesión. No se agregó nada a `router/index.ts`.
4. `Mi2026DemoPage.vue` suma la vista `aviso` y un marco de teléfono: Chrome no baja de ~500 px de ancho de ventana, así que a 390 la pantalla se medía más ancha de lo que se veía. El aviso (diálogo de Quasar, va al `<body>`) se captura a 500 de ancho.
5. Las capturas salen con `--virtual-time-budget=60000`; a veces Chrome saca la imagen antes de terminar de componer (queda un cartel «Armando las tarjetas…» de ~16 KB): el script lo detecta por el peso y reintenta (pasó 2 veces en la corrida final).
6. El mecanismo es el Chrome de Windows sin ventana (en WSL no hay Chrome), no Playwright.

## Known Stubs

Ninguno. (Todo lo de `demo-year.ts` son datos de mentira declarados, solo en desarrollo.)

## Threat Flags

Ninguno nuevo. T-225-24: la ruta solo se registra con `import.meta.env.DEV` y un test de fuente lo fija; nadie más importa la página ni los datos. T-225-25: el servidor lo apaga el propio script en `finally` y ante SIGTERM; terminó con `OK-apagado`.

## Commits

- `6d8471d04` feat(225-11): ejemplo del resumen del año solo para desarrollo
- `46e1aa81e` fix(225-11): la página de ejemplo no tapa el aviso (z-index)
- `docs(225-11)`: este resumen

## Self-Check: PASSED

- `demo-year.ts`, `Mi2026DemoPage.vue`, `demo-year-source.test.ts`: existen
- commits `6d8471d04` y `46e1aa81e` presentes en `feat/compartir-logros`
- `.docs/capturas-225/`: 35 PNG, sin `justo-2` ni `justo-4`; `capturas.log` termina en `OK-apagado`
