# 228 — Recorridos de las 13 puertas: DESPUÉS del cambio de la entrada

Corrida del 16-12 sobre la app con la entrada nueva (228-16 y 228-17), en `quasar dev`, 390x844, API simulada por escenario, Chrome de Windows sin ventana (motor B). Es la prueba de punta a punta con la que se compara el «antes» de `228-RECORRIDOS-ANTES.md`.

- **Commit sobre el que corrió:** `f1a7c1598` (rama `feat/primer-mes`). El código de la app (`el-templo-app/src/`) no cambió desde `b97f1e1fc`; los scripts de `recorridos/` son los del commit de 228-18; corrieron desde el árbol de trabajo y se commitearon al terminar. Las corridas de las puertas (`apagada`, `api-vieja`, `encendida`) usaron una versión del guion con dos retoques menos que la final (la etiqueta «por diseño» de `encendida` y el criterio de F10, ver abajo); por eso `N` y `F` se repitieron completos con el guion definitivo.
- **Scripts:** `recorridos/puertas.cjs --escenario=… --fallas`, `api-simulada.cjs`, `puertas-esperado.cjs`, `proxy-app.cjs`. Cómo repetirlo: `recorridos/README.md`.
- **Salidas** (ignoradas por git, en `/home/franco/projects/et-primer-mes/.docs/capturas-228/puertas-despues/`): una captura por variante (`<id>-<escenario>.png`), `resultado-<escenario>.json` (ruta final, rutas visitadas, pedidos de la app a la API simulada, medida de los botones) y `resultado-<escenario>.md`, más los `corrida-*.log`.

## Resultado

| Qué | Resultado |
|---|---|
| Las 25 variantes del «antes», API como alumno actual (`apagada`, `camino.mode = viejo`) | **25 de 25 llegan a la MISMA pantalla que en el «antes»** |
| Las mismas 25, API vieja sin la clave `camino` (`api-vieja`) | **16 coinciden, 9 cambian por diseño (228-16), 0 cambian sin explicación** |
| Las mismas 25, API nueva con el alumno nuevo (`encendida`, `mode = nuevo`) | 16 coinciden, 9 cambian por diseño (el alumno nuevo ya no ve el cuestionario: va al splash o al destino); todas dan lo que dice la tabla del 228-16 |
| Variantes nuevas del splash y del camino nuevo (`N01`…`N09`, `N06b`, `N06c`) | **17 de 17 pasan** |
| Casos de falla (`F2`, `F5`…`F10`) | **14 de 14 pasan**: todos terminan en Mi Templo |
| La app manda `camino=2` en `/auth/me`, login y canje | en TODAS las variantes que tocaron esos pedidos, ninguna sin la capacidad |
| Hallazgos reales de la app | **ninguno** (los 3 FALLA que vi en el camino fueron errores del guion, ver abajo) |

Nota de conteo: las puertas son **25 variantes**, no 24. `228-RECORRIDOS-ANTES.md` dice «24 de 24» en el encabezado, pero su tabla y el `resultado.json` del antes tienen 25 filas (y las 25 coincidían). Acá se comparan las 25.

Corridas completas usadas: 3 de las 4 permitidas (`apagada` 26 variantes, `api-vieja` 26, `encendida` de las puertas + N04, 26). El resto fueron subconjuntos con `--only`: `N01`/`N02` (humo), `N`, `F`, `F10` (varias veces por la depuración de abajo), `12`, y al final `N` y `F` completos otra vez con el guion definitivo.

## Las 25 variantes del «antes» con API de alumno actual (`apagada`)

La API simulada contesta `camino: { mode: 'viejo', splashPending: false, on: false }`. Esperado: igual que el «antes».

| Variante | Llegó a | «Antes» | Coincide |
|---|---|---|---|
| `01-registro` | `/onboarding` | `/onboarding` | sí |
| `02a-login-sin-marca` | `/onboarding` | `/onboarding` | sí |
| `02b-login-con-marca` | `/mi-templo` | `/mi-templo` | sí |
| `02c-login-401` | `/login` | `/login` | sí |
| `03-alta-recepcion` | `/onboarding` | `/onboarding` | sí |
| `04a-magic-link` | `/reservas` | `/reservas` | sí |
| `04b-magic-link-recarga` | `/onboarding` | `/onboarding` | sí |
| `04c-magic-link-roto` | `/login` | `/login` | sí |
| `05-prueba-autoservicio` | `/onboarding` | `/onboarding` | sí |
| `06-wellhub` | `/onboarding` | `/onboarding` | sí |
| `07-invitacion` | `/activar-invitacion` | `/activar-invitacion` | sí |
| `08-reinstalar` | `/login` | `/login` | sí |
| `09a-vencida-refresh-ok` | `/mi-templo` | `/mi-templo` | sí |
| `09b-vencida-refresh-401` | `/login` | `/login` | sí |
| `09c-vencida-red` | `/mi-templo` | no `/login` | sí |
| `10-500` | `/mi-templo` | `/mi-templo` | sí |
| `10-sin-respuesta` | `/mi-templo` | `/mi-templo` | sí |
| `10-lento` | `/mi-templo` | `/mi-templo` | sí |
| `10-429` | `/mi-templo` | `/mi-templo` | sí |
| `10-401` | `/login` | `/login` | sí |
| `10-403` | `/login` | `/login` | sí |
| `11-app-vieja-ruta-interna` | `/onboarding`, sin «Saltear» ni «Cerrar sesión» | `/onboarding`, sin salida | sí |
| `12-reinicio-android` (solo la recarga) | `/onboarding` | `/onboarding` | sí |
| `13a-ruta-interna-sin-sesion-web` | `/mi-templo` | `/mi-templo` | sí |
| `13b-notificacion-con-sesion` | `/onboarding` | `/onboarding` | sí |

Además `N06b` (`/bienvenida` a mano con un alumno actual): `/mi-templo`, sin splash.

## Las 25 variantes con API vieja, sin la clave `camino` (`api-vieja`)

La API simulada no manda `camino` y contesta 404 en `/members/camino/*`. Es lo que ve la app nueva si se despliega antes que la API, y lo que pasa si la API falla en leer el camino.

| Variante | Llegó a | «Antes» | Coincide con el «antes» |
|---|---|---|---|
| `01-registro` | `/mi-templo` | `/onboarding` | **cambio esperado por diseño (228-16)** |
| `02a-login-sin-marca` | `/mi-templo` | `/onboarding` | **cambio esperado por diseño (228-16)** |
| `02b-login-con-marca` | `/mi-templo` | `/mi-templo` | sí |
| `02c-login-401` | `/login` | `/login` | sí |
| `03-alta-recepcion` | `/mi-templo` | `/onboarding` | **cambio esperado por diseño (228-16)** |
| `04a-magic-link` | `/reservas` | `/reservas` | sí |
| `04b-magic-link-recarga` | `/reservas` | `/onboarding` | **cambio esperado por diseño (228-16)**: el alumno ya no va al cuestionario; la recarga cae en el destino |
| `04c-magic-link-roto` | `/login` | `/login` | sí |
| `05-prueba-autoservicio` | `/mi-templo` | `/onboarding` | **cambio esperado por diseño (228-16)** |
| `06-wellhub` | `/mi-templo` | `/onboarding` | **cambio esperado por diseño (228-16)** |
| `07-invitacion` | `/activar-invitacion` | `/activar-invitacion` | sí |
| `08-reinstalar` | `/login` | `/login` | sí |
| `09a-vencida-refresh-ok` | `/mi-templo` | `/mi-templo` | sí |
| `09b-vencida-refresh-401` | `/login` | `/login` | sí |
| `09c-vencida-red` | `/mi-templo` | no `/login` | sí |
| `10-500` | `/mi-templo` | `/mi-templo` | sí |
| `10-sin-respuesta` | `/mi-templo` | `/mi-templo` | sí |
| `10-lento` | `/mi-templo` | `/mi-templo` | sí |
| `10-429` | `/mi-templo` | `/mi-templo` | sí |
| `10-401` | `/login` | `/login` | sí |
| `10-403` | `/login` | `/login` | sí |
| `11-app-vieja-ruta-interna` | `/reservas` | `/onboarding` | **cambio esperado por diseño (228-16)**: antes era el cuestionario sin salida; ahora entra al destino |
| `12-reinicio-android` (solo la recarga) | `/mi-templo` | `/onboarding` | **cambio esperado por diseño (228-16)** |
| `13a-ruta-interna-sin-sesion-web` | `/mi-templo` | `/mi-templo` | sí |
| `13b-notificacion-con-sesion` | `/reservas` | `/onboarding` | **cambio esperado por diseño (228-16)** |

Las 9 que cambian son todas la misma causa: un alumno SIN la marca del cuestionario viejo, con una API que no manda `camino`, antes iba al cuestionario y ahora entra (a Mi Templo, o al destino que traía). Ninguna otra cambió. Las 16 restantes (con marca, sin sesión, sesión vencida, mala red, 401/403, magic link, invitación) dan lo mismo que antes. Además `N06c` (`/bienvenida` a mano con la API vieja): `/mi-templo`.

## Las 25 variantes con el alumno nuevo (`encendida`)

La API simulada contesta `camino: { mode: 'nuevo', splashPending: true, on: true }` a quien no tiene la marca vieja (a quien sí la tiene le contesta `viejo`, como haría la API).

| Variante | Llegó a | Pasó por | Resultado |
|---|---|---|---|
| `01-registro` | `/bienvenida` | `/bienvenida`, nunca `/onboarding` | splash (`/auth/me?camino=2` tras el registro) |
| `02a-login-sin-marca` | `/bienvenida` | idem | splash |
| `02b-login-con-marca` | `/mi-templo` | nunca `/bienvenida` | como el antes |
| `02c-login-401` | `/login` | | como el antes |
| `03-alta-recepcion` | `/bienvenida` | idem 02a | splash |
| `04a-magic-link` | `/reservas` | nunca splash | como el antes: el destino manda |
| `04b-magic-link-recarga` | `/reservas` | nunca `/onboarding` ni splash | cambio por diseño: antes `/onboarding` |
| `04c-magic-link-roto` | `/login` | | como el antes |
| `05-prueba-autoservicio` | `/bienvenida` | idem 02a | splash |
| `06-wellhub` | `/bienvenida` | idem 02a | splash |
| `07-invitacion` | `/activar-invitacion` | nunca splash | como el antes |
| `08-reinstalar` | `/login` | | como el antes |
| `09a`, `09b`, `09c` | `/mi-templo`, `/login`, no `/login` | | como el antes |
| `10-500`, `10-sin-respuesta`, `10-lento`, `10-429` | `/mi-templo` | nunca `/onboarding` ni splash | como el antes |
| `10-401`, `10-403` | `/login` | | como el antes |
| `11-app-vieja-ruta-interna` | `/reservas` | nunca `/onboarding` ni splash | cambio por diseño: deep link con splash pendiente va al destino; antes `/onboarding` |
| `12-reinicio-android` (recarga) | `/mi-templo` | | cambio por diseño: antes `/onboarding` |
| `13a-ruta-interna-sin-sesion-web` | `/mi-templo` | | como el antes |
| `13b-notificacion-con-sesion` | `/reservas` | nunca `/onboarding` ni splash | cambio por diseño: antes `/onboarding` |

(La etiqueta «NO (cambió sin explicación)» que ven el `corrida-encendida.log` y el `.md` de esa corrida para estas 9 es un defecto del guion: en `encendida` la comparación con el «antes» no tenía caso «por diseño». Se corrigió en `puertas.cjs` después de la corrida; el log no se tocó. El destino de cada una es el que dice la tabla del 228-16.)

## Variantes nuevas (alumno nuevo, camino encendido)

«Pedidos» sale de lo que la API simulada recibió de la app.

| Variante | Qué hace | Llegó a | Resultado |
|---|---|---|---|
| `N01-splash-primer-login` | login del alumno nuevo | `/bienvenida` (frase de la apertura entrando, «Saltear» arriba a la derecha) | pasa; 1 `splash/shown` |
| `N01a-splash-apertura-final` | espera la apertura entera | `/bienvenida` («TU CUERPO ES TU TEMPLO.» y «Tocá para seguir») | pasa |
| `N01b-splash-lamina` | un toque | `/bienvenida`, segunda pantalla (lámina «Reservá tu clase») | pasa |
| `N01c-splash-cierre` | recorre hasta el cierre sin pulsar | `/bienvenida`, cierre «Nos vemos en clase» (+5 de Aura) con «Reservá tu clase» y «Entrar a la app» | pasa; 1 `steps/1/complete` al llegar al cierre |
| `N02-splash-saltear` | «Saltear» | `/mi-templo` | pasa; 1 `splash/shown`, 1 `steps/1/skip`, 0 `complete` |
| `N03-splash-terminar` | todo el splash hasta el botón del cierre | `/mi-templo` | pasa; 1 `complete` del paso 1, 0 `skip` |
| `N04-splash-atras` | «Saltear», luego el botón atrás | `/mi-templo` | pasa; no volvió a `/bienvenida`; el largo del historial no cambió al saltear (3 y 3): fue un `replace` |
| `N05-splash-recarga` | recargar a mitad del splash | `/mi-templo` | pasa; no hay segundo `splash/shown` |
| `N05b-recarga-shown-500` | igual, con `splash/shown` en 500 | `/mi-templo` | pasa: manda la marca local |
| `N05c-contexto-nuevo-ya-visto` | sesión guardada, sin marca local, el servidor ya recibió `splash/shown` | `/mi-templo` | pasa; 0 `splash/shown` |
| `N06a` | `/bienvenida` a mano, splash ya visto | `/mi-templo` | pasa |
| `N06b` | `/bienvenida` a mano, alumno actual (modo viejo) | `/mi-templo` | pasa |
| `N06c` | `/bienvenida` a mano, API vieja | `/mi-templo` | pasa |
| `N07-segunda-entrada` | saltea y vuelve a abrir (`/`) | `/mi-templo` | pasa; nunca `/bienvenida` |
| `N07b-segunda-entrada-shown-500` | igual con `splash/shown` en 500 (el servidor sigue ofreciéndolo) | `/mi-templo` | pasa: manda la marca local |
| `N08-deep-link-con-splash-pendiente` | sesión y `/reservas` directo | `/reservas` | pasa; 0 `splash/shown` |
| `N09-magic-link-reabrir` | magic link a `/reservas` (sin splash) y después abrir `/` | `/reservas`, luego `/bienvenida` | pasa |

## Casos de falla

Todos con el camino encendido y todos terminan en Mi Templo.

| Variante | Falla | Llegó a | Resultado |
|---|---|---|---|
| `F2a-api-cortada` | ningún pedido recibe respuesta, sesión guardada | `/mi-templo` | pasa; nunca `/onboarding` ni `/bienvenida` |
| `F2b-api-503` | 503 en todo | `/mi-templo` | pasa |
| `F2c-me-lento-alumno-nuevo` | `/auth/me` tarda 9,5 s (tope de la app 8 s); espera 11,5 s | `/mi-templo` | pasa: aunque el perfil llegue tarde, no salta el splash ni el cuestionario |
| `F5-splash-shown-500` | `splash/shown` en 500 | `/bienvenida` → saltear → `/mi-templo` | pasa: el splash se ve igual |
| `F6-saltear-pasos-500` | `steps/1/skip` en 500 | `/mi-templo` | pasa |
| `F6b-terminar-pasos-500` | `steps/1/complete` en 500 | `/mi-templo` | pasa |
| `F7-eventos-500` | `events` en 500 | `/mi-templo` | pasa |
| `F8-camino-api-500` | toda `/members/camino/*` en 500 | `/mi-templo` | pasa |
| `F8b-camino-api-rara` | toda `/members/camino/*` responde 200 con otra forma | `/mi-templo` | pasa |
| `F8c-camino-api-lenta` | toda `/members/camino/*` tarda 9,5 s; «Saltear» | `/mi-templo` en 1,5 s | pasa: no espera a la API |
| `F8d-camino-api-lenta-terminar` | ídem, botón del cierre | `/mi-templo` en 1,5 s | pasa |
| `F9a-camino-forma-rara-login` | el login trae `camino` con otra forma | `/mi-templo` | pasa; nunca `/onboarding` ni splash |
| `F9b-camino-forma-rara-arranque` | `/auth/me` trae `camino` con otra forma | `/mi-templo` | pasa |
| `F10-chunk-del-splash` | el pedido del módulo del splash se corta (proxy) | `/mi-templo` | pasa: una sola carga del documento `/mi-templo`, ninguna de `/bienvenida`, y ningún pedido del módulo roto después de cargar `/mi-templo` |

## Lo que se miró con los ojos (herramienta de lectura de imágenes)

- `N01-splash-primer-login-encendida.png`: apertura de película, fondo de estatua, la frase «Esto no es un gimnasio. Es una escuela de calistenia.» entrando (tenue porque está en la animación), «Saltear» arriba a la derecha entero y sin nada encima. No hay pantalla en blanco.
- `N01a-splash-apertura-final-encendida.png`: «TU CUERPO ES TU TEMPLO.», la raya y «Tocá para seguir» abajo; «Saltear» visible. Texto entero.
- `N01b-splash-lamina-encendida.png`: la tarjeta «Reservá tu clase», los pasos 1 y 2 con las capturas de la app, «Tocá para seguir» y «Saltear» arriba. Nada cortado.
- `N01c-splash-cierre-encendida.png`: moneda «+5 AURA», «NOS VEMOS EN CLASE», «Reservá tu clase» y «Entrar a la app» entre los bordes.
- `N02-splash-saltear-encendida.png` (Mi Templo tras «Saltear») y `N05`, `N04`, `F10`: Mi Templo dibujado completo (cabecera, «Tu entrenamiento», tarjetas, barra inferior). Una burbuja «no simulado» abajo: es de la API simulada (los pedidos que no simulo dan 404), no de la app.
- Las medidas por código coinciden: «Saltear» mide 65x26 en (311, 13), dentro de 390x844, `elementFromPoint` en su centro da el propio botón; «Reservá tu clase» 342x48 en (24, 707) y «Entrar a la app» 342x43 en (24, 765); texto sin cortar medido con un `Range`.

## Errores del guion que aparecieron (no son de la app)

1. **«Saltear» cortado (falso positivo).** La primera versión medía el recorte con `scrollWidth > clientWidth`; el `::after` del botón agranda el área de toque (`inset: -10px`) y hace crecer `scrollWidth` sin cortar el texto, que en la captura se ve entero. Ahora el texto se mide con un `Range` contra el botón y la pantalla.
2. **Puerta 12 en `api-vieja`: «pasó por /onboarding y no debía».** El guion abre la URL `/onboarding` (es el paso de la puerta); esa URL figura como primera ruta visitada aunque el router la reemplace antes de dibujar nada (termina en `/mi-templo`). Se quitó la afirmación `nunca /onboarding` de la puerta 12; sigue afirmándose la ruta final. Se repitió esa variante (pasa).
3. **F10, primeras corridas.** (a) Un tope de 4 pedidos del módulo cortado era arbitrario: son 7 pedidos en una ráfaga de 15 ms y después UNA sola carga de `/mi-templo`, sin más pedidos (ver observaciones). Ahora el criterio es «una carga de `/mi-templo`, ninguna de `/bienvenida`, ningún pedido del módulo roto después de cargar `/mi-templo`». (b) El puerto 9230 del proxy no era alcanzable desde el Chrome de Windows y un puerto recién abierto tarda unos segundos en verse; con 9231 y 4 s de espera anda. Es una lección del motor B, anotada en el README.

## Observaciones (no son fallas)

- **F10, ráfaga de 7 pedidos del módulo roto.** Cuando el pedido del módulo del splash falla, la app lo pide 7 veces en menos de 15 ms (no investigué por qué siete) y enseguida recarga a `/mi-templo`. No hay bucle: una sola carga de `/mi-templo`, ninguna de `/bienvenida` y nada pedido en los 9 s siguientes. Queda anotado por si 228-19 o el cierre quieren mirar por qué hay siete intentos.
- **Tiempos de Saltear.** De «Saltear» a Mi Templo pasan 1,5 a 2,5 s: es la compilación de Mi Templo en modo desarrollo (con la API de camino tardando 9,5 s también fueron 1,5 s). El tope que afirma el guion es 6 s (la API tardaba 9,5 s), así que sigue probando que no se espera a la API.
- **Botón atrás.** Se probó una vez; el historial tenía 3 entradas, el atrás no cambió de ruta ni pasó por `/bienvenida`, y el largo del historial no crece al saltear (`replace`). No es una prueba de todas las combinaciones de historial (la prueba de código del 228-17 cubre `push` frente a `replace`).
- **`hoy` y `api-vieja` son lo mismo.** Con la app nueva, «la API de hoy» (sin `camino`) es la API vieja. El escenario `hoy` queda como alias.

## Lo que no se automatizó (sigue siendo de Franco o de un teléfono)

El reinicio nativo de Android (puerta 12), el toque de una notificación y `appUrlOpen` (13), la app vieja de las tiendas (11, la fija el test C contra la API), el alta sin email (3b). Tampoco se probó en un teléfono ni con `Capacitor` nativo: este recorrido es el navegador de escritorio con un iframe de 390x844. Los textos y el contenido de Mi Templo no se miran más allá de lo dicho arriba.

## Tests que acompañan (todos sin tocar)

`test/puertas-de-entrada.test.ts` 44, `-arranque` 23, `-deep-link` 15, `test/router-guard.test.ts` 22, `test/camino` 229 (puertas 80 + contenido 149) y `src/modules/camino` 409: todo verde. `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.
