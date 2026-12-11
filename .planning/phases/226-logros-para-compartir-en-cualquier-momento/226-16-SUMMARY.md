---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 16
subsystem: app
tags: [share, achievements, demo, desarrollo, vue]
requires: ["226-15"]
provides:
  - "demo-hazanas.ts: cinco alumnos DE MENTIRA (AchievementsData), parseHazanasDemoQuery, defaultNoticeRef y demoAchievementPiece"
  - "HazanasDemoPage.vue y la ruta /hazanas-demo (solo import.meta.env.DEV, sin sesión): barra, Mis hazañas y aviso con los componentes reales"
  - "demo-piece.ts: cuatro piezas de hazaña (sesiones, antigüedad, especiales, podio) en /compartir-demo"
affects: [226-17]
key-files:
  created:
    - el-templo-app/src/modules/share/demo-hazanas.ts
    - el-templo-app/src/pages/HazanasDemoPage.vue
    - el-templo-app/src/modules/share/__tests__/demo-hazanas.test.ts
    - el-templo-app/src/modules/share/__tests__/demo-hazanas-source.test.ts
  modified:
    - el-templo-app/src/modules/share/demo-piece.ts
    - el-templo-app/src/modules/share/__tests__/demo-piece.test.ts
    - el-templo-app/src/pages/ShareDemoPage.vue
    - el-templo-app/src/router/routes.ts
    - el-templo-app/src/router/guards.ts
key-decisions:
  - "Un quinto alumno «maximo» (María Guadalupe) con el nombre más largo y las cuatro monedas con dos dígitos, para ver el peor caso de ancho de la barra"
  - "La barra de la demo repite el armado de MiTemploHeader (misma estructura flex) porque el encabezado real lee stores; incluye la ficha de Aura real (AuraChip)"
metrics:
  tasks: 2
  commits: 2
---

# Phase 226 Plan 16: Pantallas de prueba de las hazañas Summary

En desarrollo hay una URL por variante, sin sesión ni servidor, para mirar la barra de Mi Templo con las monedas, «Mis hazañas» y el aviso de hazaña nueva con los componentes reales y alumnos de mentira, y las cuatro piezas de hazaña dentro de `/compartir-demo`. Las capturas reales de las dos pantallas salen sin errores en Chrome.

## Hallazgo importante (riesgo de ancho del plan 12: CONFIRMADO)

A 360 px la fila de monedas se pisa con la ficha de Aura: la cuarta moneda (podio) queda tapada, parcial o casi totalmente, en TODOS los alumnos (con 4 monedas). Con «María Guadalupe» (ficha más ancha por «12.480», nombre cortado con «…») la cuarta moneda queda casi toda tapada y la tercera apenas libre. Se ve en `/hazanas-demo?vista=barra&ancho=360` (capturas hechas en un directorio temporal, no commiteadas). A 320 px es peor. No se corrigió: el arreglo está en `AchievementMedals.vue` / `MiTemploHeader.vue` (plan 12), fuera de este plan. La causa es la estructura: la fila de monedas mide ~177 px (4 × 34 + relleno de la contramarca + separación) y es `flex: none`, mientras la columna de texto es `flex: 1; min-width: 0` entre la foto (52) y la ficha (`flex: none`). Opciones para el orquestador: bajar la fila de monedas al ancho completo debajo de foto, nombre y ficha; o achicar la moneda a ~28 px; o pasar la ficha de Aura al renglón del nombre. Falta decidir y arreglar antes del UAT en teléfono.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `465ad8f9c` | feat(226-16): piezas de hazaña en la demo de piezas |
| `d6fae60a5` | feat(226-16): pantalla de prueba de las hazañas |

Más el commit de este resumen.

## Qué se hizo

- `demo-hazanas.ts` (puro, sin DOM, red ni stores; cada `export function` con «DE MENTIRA»): `DEMO_STUDENT_IDS = ['todo','intermedio','nuevo','menor','maximo']`, `DEMO_STUDENTS` (`name`, `aura`, `data: AchievementsData`), `DEMO_HAZANA_VIEWS`, `DEMO_WIDTHS` (320, 360, 390, 430), `parseHazanasDemoQuery`, `defaultNoticeRef` y `demoAchievementPiece`. Sofía (25 meses, 130 sesiones, 3 especiales, 4 podios), Tomás (6 meses, 62 sesiones, 0 especiales, 1 podio), Joaquín (1 mes, 7 sesiones, nada), un menor («Valentina»: monedas, `canShare: false`, `shareRef: null`, `isNew: false` en monedas y podios) y «María Guadalupe» (10 años, 57 sesiones, 25 especiales, 12 podios). Todos con `auraPerShare: 2`, `podiumsEnabled: true` y `today` fijo (`2026-12-11`). `aviso` se valida con `achievementNoticeOf` contra el alumno pedido.
- `demo-piece.ts`: `DEMO_PIECE_IDS` suma `hazana-sesiones`, `hazana-antiguedad`, `hazana-especiales` y `hazana-podio`; `demoPending` las resuelve con `demoAchievementPiece` (camino real: `achievementPendingPiece` → `buildPieceSpec` → `pieceCardOf` → `composePieceCard`). Cabecera nombra la fase 226.
- `ShareDemoPage.vue`: su índice tenía la lista escrita a mano; se sumó el grupo «Hazañas (fase 226)» (4 piezas, cada una normal, con foto oscura y sin código, y sesiones con los tres relieves) y dos enlaces al marco de «Compartir» (sesiones y podio). Cabecera con los ids nuevos.
- `HazanasDemoPage.vue`: aviso «Datos de mentira, solo desarrollo» siempre visible y enlaces entre variantes. `vista=barra`: una barra por alumno (foto, nombre, `AchievementMedals` y `AuraChip` reales, mismo relleno, separación y flex que `MiTemploHeader`) al ancho pedido (360 por defecto). `vista=hazanas`: `HazanaCards` en un marco del ancho pedido (390 por defecto). `vista=aviso`: `HazanaSplash` con `achievementNoticeOf` en un marco de 844 px de alto; si el alumno no tiene hazaña para avisar (Joaquín, menor), un texto. «Compartir» y «Ahora no» solo registran con `createLogger('HazanasDemoPage')`.
- `routes.ts`: tercera rama `import.meta.env.DEV` después de `/compartir-demo`; `guards.ts`: `'hazanas-demo'` en `authAgnosticRoutes` (ahora en varias líneas por el largo) y una línea en el comentario.

## URLs de demo (para el plan 17)

Prefijo `http://localhost:9000` (o el puerto del servidor de desarrollo). Solo existen con `quasar dev`.

Pantalla de hazañas (`/hazanas-demo`, parámetros `vista=barra|hazanas|aviso`, `alumno=todo|intermedio|nuevo|menor|maximo`, `aviso=<ref>`, `ancho=320|360|390|430`):

- Barra de todos los alumnos a 360 px (el caso del riesgo de ancho): `/hazanas-demo?vista=barra&ancho=360`
- Otros anchos: `/hazanas-demo?vista=barra&ancho=320`, `...&ancho=390`, `...&ancho=430`
- Mis hazañas: `/hazanas-demo?vista=hazanas&alumno=todo` (Sofía), `...alumno=intermedio`, `...alumno=nuevo`, `...alumno=menor`, `...alumno=maximo`
- Aviso de sesiones (por defecto): `/hazanas-demo?vista=aviso&alumno=todo` y `...alumno=intermedio` (escalón de 50), `...alumno=maximo`
- Aviso de antigüedad de Sofía: `/hazanas-demo?vista=aviso&alumno=todo&aviso=1000024`
- Aviso de especiales de Sofía: `/hazanas-demo?vista=aviso&alumno=todo&aviso=3000001`
- Aviso de podio de Sofía: `/hazanas-demo?vista=aviso&alumno=todo&aviso=4261130`
- Aviso de Tomás de antigüedad: `/hazanas-demo?vista=aviso&alumno=intermedio&aviso=1000006`
- Sin aviso (muestra el texto): `/hazanas-demo?vista=aviso&alumno=nuevo` y `...alumno=menor`

Piezas de hazaña (`/compartir-demo`, índice en `/compartir-demo`):

- `/compartir-demo?vista=pieza&pieza=hazana-sesiones` (también `hazana-antiguedad`, `hazana-especiales`, `hazana-podio`)
- Con foto: `...&fondo=foto-clara|foto-oscura|foto-color|foto-bn`; relieve: `...&fondo=anillas|barra|atleta`
- Código: `...&codigo=sin|largo`
- Pantalla «Compartir» real en el marco: `/compartir-demo?vista=app&pieza=hazana-sesiones` y `...pieza=hazana-podio`

Los refs de los avisos: Sofía sesiones 2000100, antigüedad 1000024, especiales 3000001, podio más nuevo 4261130; Tomás sesiones 2000050, antigüedad 1000006, podio 4261130. Un `aviso` ajeno o viejo se ignora y cae al de sesiones.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `<automated>` tarea 1 (`demo-piece`, `demo-piece-source`, `demo-year-source`) | 106 tests en verde (62 + 23 + 21); `git diff 2a40e1954` de los dos tests de candados vacío; `grep -c` de nombres prohibidos en `demo-hazanas.ts` = 0 |
| `demo-hazanas.test.ts` (nuevo, no pedido por el plan) | 21 tests |
| `<automated>` tarea 2 (`demo-hazanas-source`, `demo-piece-source`, `demo-year-source`, `router-guard`) | 85 tests en verde (19 + 23 + 21 + 22); el plan pedía al menos 10 candados nuevos |
| `vitest run src/modules/share src/router src/pages test/router-guard.test.ts` | 48 archivos, 1335 tests en verde |
| `check.sh app` (tras cada tarea) | `app total 8 nuevos 0` (tipa las plantillas `.vue`) |
| ESLint (todos los archivos tocados) | limpio (un `formatAura` sin uso se quitó antes del commit) |
| Prettier | aplicado a mis archivos |
| Cuentas de `routes.ts` | `mi-2026-demo` 2, `Mi2026DemoPage` 1, `hazanas-demo` 2, `HazanasDemoPage` 1 |
| Render real | Chrome de Windows con `quasar dev` (script temporal en el scratchpad, no commiteado): `/hazanas-demo` (barra 360 y 320, hazañas, avisos) y las piezas de sesiones y podio salen bien |

## Mutaciones (después de commitear, deshechas con `git checkout` del archivo propio; `git status` limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| sacar `'hazanas-demo'` de `authAgnosticRoutes` | «el pase sin sesión es por nombre» |
| `...(true` en lugar de `import.meta.env.DEV` en la ruta | «se registra dentro de import.meta.env.DEV con la rama de producción vacía» |
| `aviso` sin validar con `achievementNoticeOf` | «el aviso ajeno, viejo, mal formado o de un menor queda en null» |
| el menor con `shareRef` | «el menor no comparte: sin shareRef…» |
| la página importando `boot/axios` | «arma el aviso… sin stores» |

## Supuestos

- El plan fijaba cuatro alumnos; se sumó un quinto, `maximo`, porque la nota del orquestador pedía poder ver el nombre más largo razonable y las cuatro monedas con números de dos dígitos. Su `DEMO_STUDENT_IDS` es un superconjunto de los cuatro del plan.
- «Dos dígitos» en las cuatro monedas: antigüedad «10 años», sesiones «50», especiales «×25», podio «×12». Una antigüedad en meses con dos dígitos no existe (escalones 3, 6, 12 y luego años); las sesiones cuentan desde el estreno, por eso 57 sesiones con 10 años es coherente.
- La barra de la demo tiene un nombre de pila largo («María Guadalupe»): el real también se corta con puntos suspensivos y solo muestra el nombre de pila.
- La barra de la demo es un duplicado de la estructura de `MiTemploHeader` (no se puede montar el real sin stores); si cambia el armado de la fila, hay que cambiar también la demo (está dicho en su cabecera).
- Las monedas de la barra de la demo son botones reales de `AchievementMedals`: tocar una navega a `mis-hazanas`, que pide sesión (en desarrollo sin sesión te manda al login). No se evitó porque es el componente real.
- `ancho` por defecto: 360 en la barra y 390 en el resto; `vista=hazanas` y `aviso` también aceptan `ancho`.
- Nombres de pila de ejemplo (Sofía, Tomás, Joaquín, Valentina, María Guadalupe): los tres primeros son los del sketch 059.

## Desvíos

- Archivo de tests extra `demo-hazanas.test.ts` (21 tests de datos y lectura de la URL) que el plan no listaba.
- `ShareDemoPage.vue` entra en `files_modified` (el plan lo preveía condicionado a que el índice estuviera escrito a mano: lo estaba).
- `parseHazanasDemoQuery` devuelve además `ancho` (el contrato del plan era `{ vista, alumno, aviso }`).

## Bugs o sorpresas

- Pisado de la fila de monedas con la ficha de Aura a 360 px: confirmado, ver «Hallazgo importante». Es un defecto del plan 12, no de este.
- Nada más. Las piezas de hazaña de la demo salen por el camino real sin cambios (la de sesiones y la del podio se miraron a 1080 × 1920: moneda de cobre, número grande con «º», «LA OLÍMPICA» y el período «30 NOV AL 6 DIC»).

## Known Stubs

Ninguno. Todo dato de la demo es de mentira a propósito y está marcado.

## Threat Flags

Ninguno fuera del registro del plan. T-226-32: ruta y página solo en `import.meta.env.DEV` con la rama de producción vacía, `router/index.ts` sin excepciones propias, candados de fuente y mutaciones. T-226-33: solo datos de mentira, sin red, DOM ni stores (test de fuente), sin ids de usuario.

## Self-Check: PASSED

Archivos y commits verificados (`465ad8f9c`, `d6fae60a5`).
