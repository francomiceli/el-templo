---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 20
subsystem: app-avisos-salto-solo
tags: [camino, avisos, ping-pong, salto-solo, fail-open]
requirements: [REQ-12, REQ-20]
key-files:
  created:
    - el-templo-app/src/modules/camino/auto-step.ts
    - el-templo-app/test/camino/camino-auto-step.test.ts
    - el-templo-app/src/stores/__tests__/avisos-store-camino.test.ts
  modified:
    - el-templo-app/src/stores/useAvisosStore.ts
    - el-templo-app/src/layouts/MainLayout.vue
    - el-templo-app/src/components/ImprovementPromptDialog.vue
    - el-templo-app/src/components/RatingPromptDialog.vue
    - el-templo-app/src/stores/__tests__/avisos-store.test.ts
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/api-simulada.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs
completed: 2026-12-16
---

# Fase 228 Plan 20: el salto solo de los ping pongs II a VII (app)

Cuando la cola de avisos trae un `camino_step` válido, la app abre sola `/tu-camino/N`, pero solo en estas condiciones: el alumno está en Mi Templo, el consentimiento está en `clear`, la cola respondió en 5 s o menos, y es la primera vez en esta apertura. En cualquier otro caso no salta y el aviso de siempre sigue como hoy.

## Commits

- `a850bcf6a` test(228-20): casos del salto solo y de camino_step (en rojo)
- `cd7a432b7` feat(228-20): camino_step en la cola de avisos y decisión pura del salto
- `9080ccc96` feat(228-20): los ping pongs II a VII saltan solos desde Mi Templo
- `a7bce25cc` feat(228-20): el salto solo no abre nada si la cola tardó en responder
- `e10653a23` fix(228-20): los diálogos de calificar y sugerir no leen aviso de un camino_step
- `14a21e88b` feat(228-20): recorrido del salto solo (variantes S) con la cola de avisos simulada

## Qué se hizo

- **`useAvisosStore.ts`**: pide la cola con `params: { pieces: 1, camino: 2 }`; `PromptResult` suma `{ kind: 'camino_step'; step: number }` y la lista de kinds conocidos suma `'camino_step'`. Un `camino_step` con `step` no entero, fuera de 2 a 7 o sin capítulo se trata como un kind desconocido (`prompt = null`, `log.warn('Invalid camino_step ignored')`, F9). `reportEvent('shown')` se saltea para `share_piece` y `camino_step` y sigue igual para los demás (se dejó la condición por `kind`, no por `'aviso' in received`, para que un `rating` sin `aviso` siga fallando como hoy y no pase en silencio).
- **`modules/camino/auto-step.ts`** (puro): `resolveCaminoAutoStepRoute({ prompt, currentRouteName, alreadyHandled?, waitedMs? })`. Devuelve `{ name: 'camino-ping-pong', params: { step } }` o null. Constantes exportadas: `CAMINO_AUTO_STEP_ALLOWED_ROUTES = ['mi-templo']`, `CAMINO_AUTO_STEP_BLOCKED_ROUTES` (31 nombres: reproductor, splash, `camino-dev`, `metodo-capitulo`, `onboarding`, login/registro/olvidé/magic-link/invitación/activar, reservas, check-in, planes, contacto-ventas, volver, compartir, mi-2026, mis-hazanas, los reproductores de entrenar, desafío de la barra, perfil, cambiar clave, notificaciones, encuentro, guía, training) y `CAMINO_AUTO_STEP_MAX_WAIT_MS = 5000`.
- **`MainLayout.vue`**: un `watch(() => avisosStore.prompt)` con `router.push(target).catch(...)` y `log.warn`; flag `caminoAutoStepHandled` (una vez por apertura, se baja al desloguear) declarado ANTES de los `watch` con `immediate` (si no, falla por zona muerta temporal: lo cubre un test); un `watch(() => avisosStore.loading)` que anota cuándo se pidió la cola para calcular `waitedMs`. No toca el watch de `gate`, ni el orden de `evaluate()`, ni el prompt. No mide layout ni escribe estado en bucle.
- **`ImprovementPromptDialog.vue` y `RatingPromptDialog.vue`**: `currentAvisoId()` leía `p.aviso.id` para todo lo que no fuera `share_piece`; con el kind nuevo daba error de tipos (lo marcó `typecheck-app.sh`: 2 errores nuevos) y habría fallado en ejecución. Ahora excluyen también `camino_step`.
- **Recorrido**: `api-simulada.cjs` suma opciones de escenario (`prompt`, `promptUnaVez`, `promptEstado`, `promptLentoMs`, `pasosInicial`) sin cambiar las respuestas por defecto (la cola sigue devolviendo `{ prompt: null }`); `puertas.cjs` suma 12 variantes `S..` (escenario `encendida`, `--only=S`) y la afirmación `pedidosContienen`.

## Decisiones tomadas (ver también Desvíos)

- **Lista de PERMITIDAS además de la de bloqueadas.** El pedido decía «ante la duda sobre una ruta, NO salta». El plan solo tenía una lista de bloqueadas, que deja saltar desde cualquier ruta que nadie haya pensado. La decisión exige estar en `mi-templo` (la lista de bloqueadas queda como segunda defensa documentada y gana si una ruta estuviera en las dos). Consecuencia: un deep link, una notificación o cualquier pantalla donde ya esté el alumno nunca se interrumpe.
- **Tope de 5 s a la cola** (`waitedMs`), por el pedido «si la cola tarda, no salta». Una respuesta tardía aparecería de golpe cuando el alumno ya está haciendo algo en Mi Templo. El paso queda ofrecido en el servidor y sigue en la tarjeta de Mi Templo. 5 s es una elección mía: [DECIDIR] si Franco prefiere otro número.
- El flag `caminoAutoStepHandled` vive en el layout, que se desmonta al entrar al ping pong (la ruta es de nivel raíz) y se vuelve a montar al volver. No importa: el `watch` del prompt no es `immediate` y el store ya evaluó (`evaluated`), así que al volver nada vuelve a disparar el salto. El recorrido S02 lo comprueba en el navegador. El prompt `camino_step` queda en el store y no se limpia (limpiarlo dejaría pasar al pop-up de dirección justo después del ping pong).

## Resultados reales (todo en primer plano salvo lo marcado)

- Tests nuevos: `test/camino/camino-auto-step.test.ts` 78 de 78 (tabla de la decisión, 6 pasos, rutas bloqueadas, F9, tope de espera, lectura del `.vue`, diálogos), `src/stores/__tests__/avisos-store-camino.test.ts` 23 de 23.
- Tests existentes del store de avisos (`src/stores/__tests__/avisos-store.test.ts`): pasan, con la excepción de abajo.
- Caracterización y camino, sin tocar: `test/puertas-de-entrada.test.ts`, `-arranque`, `-deep-link`, `test/router-guard.test.ts`, `src/layouts/__tests__/main-layout-source.test.ts` y `main-layout-camino-source.test.ts`, el store de avisos, `test/camino` y `src/modules/camino`: 23 archivos, 973 de 973. `git diff 771b0c20f` de los 3 archivos de puertas y de `router-guard.test.ts`: 0 líneas quitadas.
- Suite entera de la app: 296 archivos, 6977 de 6977 (antes 6876; no hay fallas).
- `eslint` sobre `src/stores`, `src/modules/camino`, `src/layouts`, los dos diálogos y `test/camino`: limpio. `prettier --check`: limpio.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base (la primera pasada dio 2 nuevos, los diálogos de arriba; arreglados).
- `node --check` de `puertas.cjs` y `api-simulada.cjs`: bien.

## Mutaciones (de a una, revertidas; árbol limpio al final)

Con los tests: rojo en step >= 1, sin `alreadyHandled`, sin lista de permitidas, `home` permitida, sin tope de espera, tope exclusivo, sin dato de espera, layout sin `waitedMs`, layout sin `.catch`, layout sin el flag, layout sin pasar `alreadyHandled`, layout sin chequear `gate`, flag declarado después de los `watch` (zona muerta), layout que limpia el prompt, store sin validar el paso, store sin `camino: 2`, `camino_step` que reporta `shown`, `camino_step` fuera de los kinds conocidos.

SOBREVIVEN (equivalentes, por defensa en capas, no por hueco): aceptar `step` 8, decimales o texto (los tres los frena igual `caminoChapter(step) !== null` / `Number.isInteger`; las pruebas de F9 igual cubren los tres valores) y sacar la lista de bloqueadas (la de permitidas ya cubre todo). Honesto: no hay prueba de que «bloqueada gana sobre permitida», porque las constantes no se pueden pisar desde un test.

En el navegador: quitar solo la lista de permitidas no se nota (la de bloqueadas todavía frena `/reservas` y `/profile`); quitar las DOS hace fallar S03b (`/profile` salta a `/tu-camino/2`). S03 (`/reservas`) pasó igual con las dos listas quitadas: la variante no sirve sola para mostrar el salto desde reservas (probablemente la cola tarda más de 5 s en el arranque de desarrollo de esa pantalla, o la ruta aún no resolvía); S03b sí lo detecta.

## Recorridos con navegador (motor B, Chrome de Windows sin ventana, API simulada)

Corridas completas usadas: **0 de 2** (todo con `--only`, que no cuenta). Salidas en `.docs/capturas-228/saltos/` (ignoradas por git) y capturas en `.docs/capturas-228/puertas-despues/`.

- **Variantes del salto solo (`--escenario=encendida --only=S`), dos corridas, la segunda con la versión final: 12 de 12 pasan.** `S01` salta a `/tu-camino/2` desde Mi Templo (1 pedido a la cola, con `pieces=1&camino=2`; la captura muestra el ping pong II real: «Tu camino · II», «CÓMO ES UNA CLASE», «Saltear»); `S02` cierra con «Saltear» (1 `steps/2/skip`) y vuelve a Mi Templo sin saltar otra vez; `S02b` reabre y queda en Mi Templo (2 pedidos a la cola, el servidor ya no lo ofrece); `S03` y `S03b` deep link a `/reservas` y `/profile`: se quedan, sin pasar por `/tu-camino/*`; `S04`, `S04b`, `S04c`, `S04d`, `S04e` (step 9, step 1, sin step, step «2» texto, kind desconocido): Mi Templo, sin salto; `S05` cola en 500: Mi Templo; `S06` cola que tarda 7 s: Mi Templo, sin salto. Las variantes de «no salta» afirman que la cola se pidió una vez (no valen si nunca se pidió).
- **Puertas de entrada, subconjunto `--only=0,1` (las 25 variantes) en los tres escenarios: 25 de 25 en cada uno** (`apagada`, `api-vieja`, `encendida`), llegando a donde dice `228-RECORRIDOS-DESPUES.md` (0 «NO (cambió sin explicación)»; las que cambian en `api-vieja` y `encendida` son las mismas 9 por diseño de 228-16/17).
- Al terminar: sin `chrome.exe` del perfil, sin servidores en 9228/9229/9231, sin `__recorridos-228.html`.

## Desvíos del plan

- **[Rule 1/2] Dos diálogos leían `p.aviso.id` sin excluir `camino_step`** (`ImprovementPromptDialog.vue`, `RatingPromptDialog.vue`), fuera de `files_modified`. Arreglado y con test de fuente (`e10653a23`).
- **Decisión más estricta que la del plan** (lista de permitidas, tope de espera): el plan permitía saltar desde cualquier ruta fuera de 4 nombres; el pedido pide ante la duda no saltar. La tabla de casos del plan (las 4 rutas bloqueadas, `metodo-capitulo`, `null`, otro kind, F9) está entera y además sumé rutas y el tope.
- **Dos afirmaciones del test del store de avisos tuvieron que cambiar** (`src/stores/__tests__/avisos-store.test.ts`, líneas del `toHaveBeenCalledWith('/communications/me/prompt', { params: { pieces: 1 } })`: la del primer `describe` y la de la fase 223). El pedido decía que pasaran «sin tocar afirmaciones», pero pedir la cola con `camino: 2` hace imposible que sigan pasando con la comparación exacta. Cambio mínimo: sumar `camino: 2` al objeto esperado, nada más (el plan lo preveía). Son tests de la fase 193/223, no de caracterización de entrada. Los demás casos quedaron sin tocar.
- **Rutas de los archivos de test**: el plan nombraba `test/avisos-store.test.ts` y `test/main-layout-source.test.ts`; viven en `src/stores/__tests__/` y `src/layouts/__tests__/`. Los casos nuevos del store van en un archivo aparte (`avisos-store-camino.test.ts`) porque el mock de logger del existente no deja ver `warn`. `test/camino/camino-auto-step.test.ts` está donde decía el plan.
- **Escenario «clases» del recorrido**: en vez de una función en el `main`, son 12 variantes `S..` en el mismo formato que las `N..`; se corren con `--escenario=encendida --only=S`.
- `modules/guia/intro-auto-open.ts`: verificado con `grep -n nuevo`: 228-17 ya dejó la regla (`caminoMode === 'nuevo'`). Nada pendiente.
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), como en planes anteriores.
- Nombres reales usados: `kind: 'camino_step'` con `step` entero y sin `aviso`; ruta `camino-ping-pong` con `params.step` string; Mi Templo es la ruta `mi-templo` (la ruta `home` es solo un redirect y no está permitida); `useCaminoStore` no se usa en este plan.

## Textos [BORRADOR]

Ninguno: el plan no agrega textos para el alumno.

## Para Franco / UAT

- Probar en el teléfono con un alumno nuevo del camino, después de una clase que habilite el II: al abrir la app cae en Mi Templo y salta solo al ping pong; si lo cierra o saltea, no vuelve a saltar y el paso queda en la tarjeta. Con un deep link o un toque de notificación, el alumno llega a donde iba.
- Decidir el tope de 5 s a la cola y si quiere sumar más rutas permitidas (hoy solo Mi Templo).
- Aviso heredado: el salto solo no se probó con el consentimiento de comunidad en `pending`; en ese caso la cola no se pide en esa apertura (comportamiento de siempre).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay endpoints ni rutas nuevas. La app valida `kind` y `step` del servidor antes de navegar (T-228-20-01) y la navegación se atrapa con `.catch` (T-228-20-02).

## Self-Check: PASSED

- Archivos creados y commits `a850bcf6a`, `cd7a432b7`, `9080ccc96`, `a7bce25cc`, `e10653a23`, `14a21e88b` verificados en `feat/primer-mes`.
