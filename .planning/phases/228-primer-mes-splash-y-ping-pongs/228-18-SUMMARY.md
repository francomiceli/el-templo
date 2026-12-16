---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 18
subsystem: recorridos-navegador
tags: [recorridos, chrome, api-simulada, splash, fail-open, camino]
requirements: [REQ-20, REQ-02, REQ-03]
key-files:
  created:
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas-esperado.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/proxy-app.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/228-RECORRIDOS-DESPUES.md
  modified:
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/api-simulada.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs
    - .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/README.md
completed: 2026-12-16
---

# Fase 228 Plan 18: recorridos de las 13 puertas después del cambio de la entrada

Las 25 variantes de las 13 puertas se repitieron en la app real (`quasar dev`, Chrome de Windows sin ventana, 390x844) con la API simulada como alumno actual, como API vieja y como alumno nuevo, más 17 variantes del splash y 14 casos de falla. No apareció ningún error real de la app. Resultado completo y sin maquillar: `228-RECORRIDOS-DESPUES.md`.

## Commits

- `449cc1eba` feat(228-18): recorridos de las 13 puertas después del cambio (API vieja, apagada, encendida y casos de falla)
- (este SUMMARY y `228-RECORRIDOS-DESPUES.md` van en el commit de documentación que sigue)

No se tocó `el-templo-app/src/` ni ningún test: `git diff f1a7c1598..HEAD --name-only` lista solo los 5 archivos de `recorridos/`.

## Resultado

| Qué | Resultado |
|---|---|
| 25 variantes del «antes», API como alumno actual (`apagada`) | 25 de 25 llegan a la misma pantalla que en el «antes» |
| 25 variantes, API vieja sin `camino` (`api-vieja`) | 16 coinciden, 9 cambian por diseño (228-16: alumno sin la marca vieja entra a Mi Templo o a su destino y no al cuestionario), 0 sin explicación |
| 25 variantes, alumno nuevo (`encendida`) | 16 coinciden, 9 cambian por diseño (splash o destino en vez de cuestionario); todas dan lo de la tabla del 228-16 |
| Variantes nuevas del splash (`N01`…`N09`, `N06b`, `N06c`) | 17 de 17 pasan |
| Casos de falla (`F2a` … `F10`) | 14 de 14 pasan, todos terminan en Mi Templo |
| `camino=2` en `/auth/me`, login y canje | siempre presente (ninguna variante lo registró faltando) |

Las puertas son 25 variantes y no 24: el encabezado de `228-RECORRIDOS-ANTES.md` contó mal; su tabla y su `resultado.json` tienen 25.

## Qué se hizo

- `api-simulada.cjs`: escenario `camino` (`ausente` = API vieja, `nuevo`, `nuevo-ya-visto`, `viejo`, `raro`); `GET /members/camino/state`, `POST steps/:n/(complete|skip)`, `splash/shown` (estado en memoria por variante: `splash/shown` apaga `splashPending`) y `events` (204); fallas (`todo` abort o 503, `pasos`, `splashShown`, `eventos`, `camino` 500 o forma rara, `caminoLentoMs`); contador de la capacidad (`camino=2` en la query de `/auth/me` y en el cuerpo de login y canje). Un alumno con la marca vieja recibe `viejo` aunque el camino esté encendido (como haría la API).
- `puertas-esperado.cjs`: `ESCENARIOS`, `ESPERADO_DESPUES` por variante y escenario, `ANTES` (la foto del 16-12).
- `puertas.cjs`: `--escenario`, `--fallas`, `--only`; mide rutas visitadas (cada 10 ms), pedidos a la API, y botones («Saltear», «Reservá tu clase», «Entrar a la app»: dentro de 390x844, `elementFromPoint` sin nada encima, texto entero con un `Range`); pasos nuevos (`tocarTexto`, `verBoton`, `terminarSplash`, `atras`, `historial`, `reiniciarVisitadas`, `esperar`); informe `resultado-<escenarios>.json` y `.md`; sale 1 si hay FALLA; apaga siempre.
- `proxy-app.cjs`: proxy delante de `quasar dev` (puerto 9231) que corta el pedido del módulo `CaminoPlayerPage.vue` para el caso F10 y cuenta las cargas de documentos. El motor B no tiene `page.route`.
- `README.md`: cómo correr, escenarios, qué se afirma, lecciones.

## Comandos y resultados reales

- Corridas completas usadas: 3 de 4. `--escenario=apagada` 26 de 26; `--escenario=api-vieja` 25 de 26 (la que falló era un error del guion, ver Desvíos) y repetida `--only=12`: 1 de 1; `--escenario=encendida --only=0,1,N04` 26 de 26.
- Subconjuntos (`--only`): `N01,N02` (humo, 1 de 4 con el detector de «cortado» que daba falso positivo), `N` (15 de 15), `F` (13 de 14, F10 por un criterio arbitrario mío), `F10` (varias, ver Desvíos), y con el guion definitivo `N` 15 de 15, `F` 14 de 14.
- `vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts test/router-guard.test.ts test/camino`: 6 archivos, 333 de 333.
- `vitest run src/modules/camino`: 11 archivos, 409 de 409.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.
- Al terminar: sin `chrome.exe` del perfil, sin servidores en 9228, 9229 y 9231, sin `public/__recorridos-228.html`, `git status --short` limpio (salvo lo de este commit).

## Desvíos y decisiones tomadas

- **Guion: «Saltear» cortado (falso positivo).** `scrollWidth > clientWidth` se disparaba por el `::after` que agranda el área de toque; ahora se mide el texto con un `Range`. La captura mostraba el texto entero.
- **Guion: puerta 12.** Afirmaba `nunca /onboarding`, pero el guion mismo abre la URL `/onboarding`, que cuenta como primera ruta visitada. Se sacó esa afirmación (sigue la ruta final) y se repitió la variante.
- **Guion: F10.** El tope de «4 pedidos del módulo» era arbitrario (son 7 en una ráfaga de 15 ms). Criterio nuevo: una carga de `/mi-templo`, ninguna de `/bienvenida`, ningún pedido del módulo roto después de cargar `/mi-templo`. Además el puerto 9230 no era alcanzable desde el Chrome de Windows y un puerto recién abierto necesita unos segundos: proxy en 9231 con 4 s de espera.
- **Etiqueta de `encendida`.** En las corridas de las puertas del escenario `encendida`, 9 filas dicen «NO (cambió sin explicación)» en el log: era un defecto del comparador (no tenía el caso «por diseño» para el camino nuevo). Se corrigió en `puertas.cjs` y se explica en `228-RECORRIDOS-DESPUES.md`; el log no se tocó. Esas 9 coinciden con la tabla del 228-16.
- **El escenario `hoy` es un alias de `api-vieja`** (con la app nueva, la API de hoy es la API vieja). El criterio del plan «sin flags da lo mismo que 228-02» no se puede cumplir al pie de la letra: 9 variantes cambian por diseño (228-16). Lo que sí se verificó: `apagada` da exactamente lo de 228-02, 25 de 25.
- **Variantes extra no pedidas:** `N01a` (apertura terminada), `N01b`, `N01c`, `N05c`, `N06a/b/c`, `N07b`, `N09`, `F2c`, `F8…F9` (camino 500, rara o lenta; forma rara en login y arranque) y la medida de botones: para mirar de verdad lo que pidió Franco.
- **Tope de «Saltear» a Mi Templo: 6 s** (no 3 s): en modo desarrollo Mi Templo tarda 1,5 a 2,5 s en compilar; con la API tardando 9,5 s el tope de 6 s igual prueba que no se espera a la API.
- **Tabla `ESPERADO_DESPUES` afinada con el código:** para 04b, 11 y 13b en `encendida` y `api-vieja` el destino es `/reservas` (deep link: nunca se desvía al splash ni al cuestionario), no «Mi Templo»; y 04b «al reabrir, splash» de la tabla del 228-16 vale para abrir en el inicio (`N09`), no para recargar en `/reservas`.
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), como en planes anteriores.

## Observaciones para el orquestador y para Franco

- **Ningún error real de la app en la entrada.** Los tres FALLA que vi eran del guion.
- **F10: ráfaga de 7 pedidos del módulo roto** en menos de 15 ms antes de recargar a `/mi-templo`. No hay bucle (una carga de `/mi-templo`, nada después) y no investigué por qué son siete. Si 228-19 o el cierre quieren mirar, está en `resultado-encendida+fallas-F10.json` (`proxy.detalle`).
- **Lo que sigue sin probarse:** teléfono real o `Capacitor` nativo, el reinicio de Android, el toque de una notificación, la app vieja de las tiendas. El botón atrás se probó una vez (más la prueba de que Saltear es un `replace`: el historial no crece).
- Capturas miradas con la herramienta de lectura: apertura, apertura final, lámina, cierre del splash y Mi Templo tras «Saltear», sin pantalla en blanco, texto cortado ni botón tapado (detalle en `228-RECORRIDOS-DESPUES.md`). La burbuja «no simulado» de Mi Templo es de la API simulada.

## Textos [BORRADOR]

Ninguno: este plan no agrega textos para el alumno.

## Known Stubs

Ninguno.

## Self-Check: PASSED

- Archivos: `puertas-esperado.cjs`, `proxy-app.cjs`, `228-RECORRIDOS-DESPUES.md` existen; commit `449cc1eba` en `feat/primer-mes`.
- `node --check` de los cuatro `.cjs`: sin errores.
