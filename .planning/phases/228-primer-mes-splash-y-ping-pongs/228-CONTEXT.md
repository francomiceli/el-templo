# Phase 228: Primer mes — splash del primer login y Tu camino en ping pongs - Context

**Gathered:** 2026-12-15
**Status:** Listo para planificar. Decisiones de producto cerradas (Franco, 14 y 15-12) y F-01 a F-05 respondidas el 15-12. Sin otra ronda de producto.
**Rama / worktree:** `feat/primer-mes` en `/home/franco/projects/et-primer-mes` (cortada de `origin/master` `771b0c20f`, con los sketches 063-069 adentro). SIN PUSH.

<domain>

## Phase Boundary

El alumno nuevo deja de pasar por un cuestionario obligatorio al entrar por primera vez. En su lugar ve un splash que se puede saltear (el primer ping pong) y, clase a clase, seis ping pongs más (pantallas cortas + dos preguntas) que saltan solos al abrir la app. Los siete completan «Tu camino». «El método» del Oráculo muestra esas mismas pantallas sin preguntas.

**Lo más importante (Franco, 15-12):** nada de esto puede romper la entrada del alumno a la app. Es su primer contacto. No hay prueba con alumnos ni grupo de control, así que todo depende de los controles automáticos.

No entra: la simplificación de la Guía más allá de El método, las directivas para los profes, tocar «¿Qué mejorarías de El Templo?» o el aviso de la mudanza, borrar el código del cuestionario viejo (tiene que seguir andando para la app vieja y para cuando está apagado).

</domain>

<decisions>

## Decisiones

### A. Producto, ya cerradas (Franco, 14 y 15-12). No se vuelven a discutir

- **P-01** El cuestionario del primer login desaparece para el camino nuevo. No queda ninguna pregunta obligatoria al entrar.
- **P-02** El primer ping pong ES el splash del primer login (sketch 063, 7 pantallas): apertura, Reservá, QR, dos preguntas, objetivo, cierre con +5.
- **P-03** El splash se puede saltear. Si lo saltea queda como paso I en la tarjeta de Mi Templo; el objetivo y el +5 llegan cuando lo completa desde ahí.
- **P-04** La marca de «ya entró» pasa a ser el primer login, no haber completado un cuestionario.
- **P-05** Objetivo: «¿Qué te mueve a entrenar?», una sola opción, en este orden: Aprender calistenia, Ganar fuerza, Ganar resistencia, Bajar de peso. Se guarda. Va al final del ping pong I.
- **P-06** «¿Qué no te funcionó hasta ahora?» va en el ping pong III (pantalla 6 de 7, antes del cierre), con «Según tus experiencias anteriores:» arriba. Se guarda para que el staff lo vea en «Sin asistencia».
- **P-07** Afuera: edad, historia con el entrenamiento, nivel, días por semana, programa recomendado y WhatsApp.
- **P-08** Avatares: deprecados. No se calculan en el camino nuevo. El admin sigue mostrando lo que haya (los nuevos quedan «Sin avatar»).
- **P-09** Aura: +5 al completar el ping pong I; +20 al completar los siete. Los ping pongs II a VI no dan Aura.
- **P-10** Son 7 ping pongs, uno por capítulo: I Tu app (063), II Cómo es una clase (064), III Tu semana (065), IV Los ejercicios (066), V Los formatos (067), VI Tus músculos (068), VII El Aura y la comunidad (069). Los siete SON lo que completa Tu camino.
- **P-11** Todos siguen el diseño del primero. Del II al VII empiezan con la pantalla de bienvenida. Al acertar «¡Correcto!», al errar «Casi.», se muestra la correcta y sigue. Sin reintento ni puntaje.
- **P-12** Cuándo aparecen: el II al VII saltan solos la próxima vez que el alumno abre la app después de la clase que los habilita. Lo que los habilita es una clase más cada uno. Nunca dos el mismo día. Si en esa apertura salta calificar la clase, el ping pong espera a la siguiente.
- **P-13** Saltear un ping pong lo deja en la tarjeta. El paso II se abre con la primera clase aunque el I esté salteado.
- **P-14** «El método» del Oráculo abre las mismas pantallas de los 7 ping pongs, sin preguntas, con los nombres nuevos, todo abierto para cualquier alumno. Leer ahí no cuenta para Tu camino. Suma: todos los formatos usados en clase (de la tabla `formats`, con tildes y voseo corregidos por nosotros), las 31 rutas con nombre y una línea, y links a las pantallas que se nombran.
- **P-15** La Guía deja de abrirse sola para quien va por el camino nuevo.
- **P-16** Sale de una: sin prueba con alumnos, sin grupo de control.

### B. Reglas del plan (Franco, 15-12)

- **R-01** El splash y los ping pongs NUNCA bloquean la entrada. Ante cualquier error el alumno entra a Mi Templo y el ping pong queda en la tarjeta. Cada caso de error, con test.
- **R-02** La API acepta la app vieja y la nueva a la vez, sin errores.
- **R-03** Se enciende con fecha de corte por gimnasio, para las altas desde ese día. Se apaga sin build. Los alumnos actuales no ven cambios.
- **R-04** Un solo archivo de contenido, sacado de los sketches, con test contra los HTML.
- **R-05** Registro por pantalla: mostrado, salteado, respondido, errores por pregunta.
- **R-06** Tabla decisión → requisito → test. Entregas que se puedan probar solas.
- **R-07** Se da por bueno cuando: CI en verde; los tests de cada puerta pasan antes y después; los tests de punta a punta recorren cada puerta en la app real; las capturas coinciden con las aprobadas; hay una consulta diaria que confirma que todo alumno dado de alta llegó a Mi Templo; Sentry se puede filtrar por alumnos nuevos.

### C. Técnicas, resueltas por Claude (Franco puede vetar cualquiera)

Las marcadas 👁 cambian algo que se ve; salen directo de una regla de arriba, por eso no se preguntan.

- **T-01 La marca vieja no se toca.** `member_profiles.onboarding_completed_at` sigue significando «completó el cuestionario viejo» y solo la escribe `POST /onboarding/complete`. El camino nuevo usa una marca propia (`camino2_entered_at`). Motivo: la app vieja decide con la marca vieja; si la reusáramos, cambiaría sola.
- **T-02 👁 App vieja + alumno nuevo = todo como hoy.** La app vieja (1.9.10 a 1.10.2, las dos familias siguen en uso) no sabe mostrar el splash: sigue viendo el cuestionario obligatorio y la tarjeta con las láminas viejas. Ninguna ruta ni forma de respuesta existente cambia; solo se agregan campos y rutas. (R-02)
- **T-03 La app nueva se anuncia sola.** Manda un parámetro de capacidad (`camino=2`) en `/auth/me`, login y canje de magic link, igual que hoy `?pieces=1`. Sin parámetro, la API responde exactamente como hoy. No se compara número de versión.
- **T-04 Entrar al camino nuevo es permanente.** La primera vez que la app nueva pide `/auth/me?camino=2` para un alumno elegible, la API estampa `camino2_entered_at`. Desde ahí la app nueva nunca lo manda al cuestionario, esté encendido o apagado.
- **T-05 Qué hace «apagado».** No entra nadie nuevo al camino nuevo (las altas vuelven a lo de hoy), no sale el splash y los ping pongs no saltan solos. Quien ya entró conserva la tarjeta y sigue entrando directo a Mi Templo.
- **T-06 Configuración.** Dos claves por gimnasio en `tenant_settings`: `primer_mes.desde` (fecha) y `primer_mes.activo`. Falta una, o tiene un valor inválido = apagado (igual que `comienzo.desde`).
- **T-07 👁 Quién ve ping pongs en la tarjeta.** Quien entró por el camino nuevo, o quien empieza su primera membresía (o su primera clase Wellhub) desde la fecha de corte. El resto de los que hoy tienen la tarjeta siguen con las láminas viejas hasta terminar: hoy son 40 a mitad de camino y unos 150 que no empezaron. (R-03)
- **T-08 El avance del camino nuevo va aparte** del contador viejo (`comienzo_read_count`), porque el viejo no puede representar «salteé el I y completé el II». Las rutas viejas de El comienzo siguen andando con su contador. El +20 queda protegido por el candado del ledger: una sola vez en la vida, por cualquiera de los dos caminos.
- **T-09 El +5 una sola vez** entre el cuestionario viejo y el ping pong I. Se agrega el candado que hoy falta en el ledger y el cuestionario viejo deja de dar Aura si el ping pong I ya la dio.
- **T-10 👁 El splash se muestra una sola vez.** Si la app se cierra a mitad del splash (llamada, Android que la reinicia), en la apertura siguiente el alumno entra a Mi Templo y el ping pong I lo espera en la tarjeta. No hay bucle posible. (R-01)
- **T-11 👁 Orden con lo demás que salta al abrir.** El splash es una pantalla propia, fuera del marco de la app, como hoy el cuestionario: mientras está, no sale ningún otro aviso. Al terminar, todo sigue como hoy (consentimiento de la comunidad, permiso de notificaciones, etc.). Los ping pongs II a VII entran en la cola de avisos que ya arma el servidor (uno por apertura): esperan si hay plan por vencer, aviso del staff, pieza para compartir o calificar la clase; pasan antes que «¿Qué mejorarías de El Templo?». (P-12)
- **T-12 Fallar abierto, en capas.** (a) El guard nuevo nunca manda al cuestionario si no pudo saber el estado. (b) El splash solo se muestra si el servidor lo ofreció y el contenido cargó; cualquier excepción dentro del splash o de un ping pong navega a Mi Templo y lo registra. (c) Guardar respuestas y registrar pantallas es «mejor esfuerzo»: nunca frena el avance. (d) Tope de tiempo en cada llamada.
- **T-13 Crons.** «Ya entró» pasa a ser marca vieja O marca nueva, para el push de la mañana y el recálculo de segmentos (hoy miran solo la vieja y dejarían afuera a todo alumno del camino nuevo). (P-04)
- **T-14 «¿Qué no te funcionó?» reusa la columna `pain_point`** (son las mismas 6 opciones que el cuestionario viejo), así lo que ya lee esa columna sigue andando. El objetivo va en una columna nueva.
- **T-15 Registro por pantalla** en una tabla nueva: alumno, ping pong, pantalla, evento (mostrado, salteado, respondido, completado, error, llegó a Mi Templo), opción elegida, si acertó, versión de la app y plataforma. La app lo manda sin esperar respuesta. Tabla nueva = subir los conteos fijos de tenancy. (R-05)
- **T-16 Versión de la app en cada apertura.** Hoy no se guarda en ningún lado salvo en el consentimiento. Se suma a `member_logins` (columna que puede quedar vacía). Sirve para la consulta diaria y para saber cuándo se puede retirar el camino viejo.
- **T-17 Sentry.** Hoy la app no le dice a Sentry quién es el usuario ni la versión. Se agrega usuario (solo id), versión y las etiquetas `camino` (viejo / nuevo) y `primer_mes` (sí / no). (R-07)
- **T-18 Contenido.** Un único archivo `camino-content.ts` con las 47 pantallas. El test abre los 7 `index.html` y compara pantalla por pantalla: tipo, títulos, párrafos, pasos, opciones, correcta, textos de «¡Correcto!» y «Casi.», botones. Los HTML aprobados mandan (ver «Diferencias» abajo). (R-04)
- **T-19 El CI empieza a correr los tests de la app.** Hoy el CI compila la app pero NO corre sus 273 archivos de test. Sin esto, «CI en verde» no dice nada sobre la entrada. Cambio de una línea en `ci.yml`. Antes hay que arreglar `test/level-display.test.ts` (2 fallas previas: espera 5 niveles y hay 6), o el CI nace rojo.
- **T-20 «Llegó a Mi Templo»** es un evento explícito que manda la app cuando Mi Templo terminó de dibujarse. La consulta diaria lista a quien entró al camino nuevo y no tiene ese evento. (R-07)
- **T-21 El cuestionario viejo no se borra** en esta fase. Se retira en otra, cuando la versión vieja ya no se use y el encendido lleve semanas sin apagarse.
- **T-22 👁 Texto del movimiento de Aura** del +5 nuevo: «Completaste tu primer paso» (hoy el del cuestionario dice «Completaste tu perfil», que ya no aplica).

### D. Respondidas por Franco el 15-12 (cambian lo que ve el alumno o el staff)

- **F-01 Quién ve el splash: cuenta el día en que abre la app por primera vez, no el día del alta.** Con esto encendido, todo alumno que nunca completó el cuestionario viejo y abre la app nueva ve el splash, aunque lo hayan dado de alta antes. Ejemplo: recepción carga a Juan el 10, se enciende el 18, Juan abre la app el 22 → splash. Nadie que ya usa la app ve cambios (1.074 de 1.075 ya tienen el cuestionario hecho). La fecha de corte queda solo para T-07 (quién ve ping pongs en la tarjeta sin haber pasado por el splash).
- **F-02 Saltear no frena el camino.** Cada clase habilita el ping pong siguiente, haya completado o no los anteriores. Los salteados se juntan en la tarjeta. El +20 llega al completar los siete. Ejemplo: Ana saltea el II, va a otra clase → le salta el III. Reemplaza, para el camino nuevo, la regla de la 222.1 «nunca más de una pendiente» (D-04, DP-2). Los cierres «El N se abre con tu próxima clase» quedan siempre ciertos.
- **F-03 El método, entero en esta fase.** Los 7 capítulos sin preguntas, más la lista de rutas y la de formatos. Claude escribe las 31 líneas de «qué trabaja», propone nombre para las 3 rutas que no tienen (HT, NC, QC) y diseña las dos listas con el estilo de los ping pongs, SIN sketch previo. Franco las ve al final, en la revisión; lo que no le guste se corrige después de construido.
- **F-04 Encendido como El comienzo, sin pantalla en el admin.** Palabras de Franco: «el comienzo se agregó sin problema hace muy poco, supongo que se podrá hacer de la misma manera ahora». La migración siembra las claves en `tenant_settings` solo para El Templo, con la fecha del día en que corre en cada base. Apagar o cambiar la fecha = un cambio en esa tabla que hace Claude por el servidor (con el OK de Franco cada vez), sin build.
- **F-05 Sin dependencias nuevas.** Palabras de Franco: «usemos los tests que ya tenemos». Lectura de Claude: no se agrega Playwright al repo ni al CI. El CI cuida la entrada con los tests de la API y de la app (T-19). Los recorridos de cada puerta en la app real y las capturas se hacen con el Playwright que ya está instalado en la máquina (`~/tools/playwright`), con los scripts guardados en la carpeta de la fase, y se corren antes de cada push de esta fase. No quedan corriendo solos después.

### E. Técnicas que salen de las respuestas (Claude)

- **T-23 Cuándo se habilita cada ping pong (de F-02).** El I, desde que entra. El N (de II a VII), cuando el alumno lleva N−1 clases contadas desde su inicio (misma cuenta que hoy: desde la primera membresía paga o la primera clase Wellhub, sin la sesión de prueba). Cada uno salta solo UNA vez; después vive en la tarjeta. Si hay varios habilitados sin ofrecer, sale el de número más bajo, uno por día.
- **T-24 👁 El método nuevo lo ven todos los alumnos con la app nueva** mientras esté encendido (P-14: «para todos, nuevos y viejos»). Apagado, vuelve El método de hoy. Es el único cambio que ven los alumnos actuales.
- **T-25 Textos de rutas y formatos por migración.** Las líneas de las rutas, los 3 nombres que faltan y las correcciones de tildes y voseo de `formats.description` son datos de prod: entran por migración, un solo texto para Entrenar y para El método. La app los lee por una ruta nueva de solo lectura.
- **T-26 Encendido al desplegar (de F-04).** La API se despliega primero y queda encendida con la fecha de ese día; no pasa nada hasta que haya una app nueva en las tiendas, porque la app vieja nunca pide el camino nuevo (T-03).

</decisions>

<entry_map>

## Mapa de puertas de entrada (cómo funciona HOY)

**No existe el login por DNI.** Se entra con email y contraseña. El DNI solo se usa para que no haya dos altas iguales.

| # | Puerta | Qué pasa hoy | Marca vieja al entrar |
|---|---|---|---|
| 1 | Registro propio (email + contraseña) | Crea el usuario como freemium, sin perfil. La app lo manda al cuestionario. | Vacía |
| 2 | Login con contraseña | Devuelve `onboardingCompleted`. La app decide: invitación pendiente → activar; sin marca → cuestionario; si no → Mi Templo. | Según el caso |
| 3 | Alta por recepción (contraseña temporal) | Usuario sin perfil. Primer login → cuestionario. | Vacía |
| 4 | Magic link de campaña | Canje por POST, vale 7 días, se puede usar varias veces. La app salta el cuestionario SOLO mientras no se cierre (el permiso vive en memoria): al reabrir, cae al cuestionario. | Según el caso |
| 5 | Sesión de prueba | (a) Lead cargado por recepción: entra por magic link o contraseña temporal. (b) Autoservicio: se registra y reserva la prueba. En los dos, cuestionario. | Vacía |
| 6 | Wellhub | El webhook crea al visitante; no puede entrar hasta que el staff le habilita el acceso. Después, login normal → cuestionario. | Vacía |
| 7 | Invitación de un amigo | Login → «activar invitación» → después cuestionario. | Vacía |
| 8 | Reinstalar | Sin sesión guardada → login → lo que diga la marca. | Según el caso |
| 9 | Sesión vencida | La app renueva sola. Si la renovación es rechazada → login. Si falla por red → NO desloguea. | — |
| 10 | Arranque con mala red | Entra en modo «optimista» sin perfil: llega a Mi Templo. Hasta 16 s de pantalla vacía en el peor caso. Cuando el perfil llega, la siguiente navegación lo patea al cuestionario sin aviso. | — |
| 11 | App vieja | Todo `member` sin marca va al cuestionario desde cualquier pantalla. El cuestionario no tiene salida (ni saltear ni cerrar sesión). Si falla el envío final, queda en la pregunta 5 con un cartel. | Vacía |
| 12 | Android reinicia la app | Solo se recupera Compartir (pieza y origen de la foto, 10 minutos) y el intento del Desafío de la Barra. Nada del cuestionario: vuelve a empezar. | — |
| 13 | Tocar una notificación / link | Sin sesión guarda el destino y va a login. Con sesión pasa por el mismo guard: sin marca, cuestionario. | — |

Detalle y el test que fija cada caso: `228-PUERTAS.md` (5 archivos de test, 131 casos, todos en verde el 15-12, sin tocar `src/`).

**Formas en que hoy un alumno queda trabado** (las que esta fase tiene que cerrar o no empeorar): cuestionario sin salida; campo `onboardingCompleted` ausente se lee como «no completó»; el permiso del magic link se pierde al reabrir; fallo del envío final sin camino para entrar; perfil que llega tarde y patea al cuestionario.

</entry_map>

<prod_data>

## Datos de prod (solo lectura, 2026-12-15)

- **A mitad del cuestionario viejo: nadie.** De 1.075 alumnos que abrieron la app en 30 días, 1 solo no lo tiene completo (porque hoy es obligatorio).
- **A mitad de El comienzo: 40** (29 leyeron 1 sección, 9 leyeron 2, 1 leyó 3, 1 leyó 4). Ninguno terminó. `comienzo.desde` = 2026-11-07, solo El Templo.
- **Dados de alta que todavía no abrieron la app:** de 503 usuarios creados en 30 días, 348. Son los primeros que van a estrenar lo nuevo (F-01).
- **Altas que hacen el cuestionario:** entre 2 y 12 por día.
- **Versiones** (el único registro es el del consentimiento, del 2 al 15-12; no hay dato en vivo): 1.9.11 → 413 alumnos, 1.9.10 → 208, 1.10.0 → 136, 1.10.1 → 68, 1.10.2 → 9, web → 16. En los últimos 3 días casi todo es 1.10.x. **Conclusión: la API tiene que seguir aceptando 1.9.10 en adelante, no solo 1.10.x.**
- **Teléfonos:** iPhone 470, Android 332 (con notificaciones, 30 días). 869 alumnos abrieron la app en 7 días.

Consultas: `.docs/primer-mes-2026-12-14/consultas/q19.sql`.

</prod_data>

<sketch_notes>

## Los 7 HTML aprobados

47 pantallas: 063 → 7, 064 → 6, 065 → 7, 066 → 7, 067 → 7, 068 → 6, 069 → 7. Todo el texto está en el markup, en `section.screen[data-s]`, con las mismas clases en los siete. Las preguntas traen la correcta y los dos textos en `data-correct`, `data-ok`, `data-bad`. «¡Correcto!» y «Casi.» están en el `<script>`. Se puede extraer todo de forma automática.

**Diferencias entre lo anotado y los HTML. Manda el HTML (es lo que Franco aprobó mirando):**

- El botón dice **«Saltear»** en todos (no existe «Ahora no»). Está en todas las pantallas salvo los cierres.
- 064: los cuatro bloques van en cajas (la regla «las listas no van en cajas» se cumple en 065, 067 y 069, no acá). El cuarto dice «Athlos / Epikos».
- 065: el título es «¿Qué no te funcionó hasta ahora?» y hay una sola frase de respuesta para las 6 opciones.
- 067: «I Go, You Go», con coma.
- 068, pregunta 2: el texto al acertar («Lo encontrás en Oráculo, en Tus músculos.») responde «dónde» y la pregunta es «qué ves». Posible error de texto: se respeta el HTML y se avisa a Franco.
- 063 y 065: el HTML no dice si la elección es de una o de varias. Vale P-05 (una) y, por igualdad, una en 065.
- La apertura de 063 dura unos 15 s y el HTML no define si un toque la corta: en la app, tocar pasa a la pantalla siguiente y «Saltear» está desde el primer segundo (R-01).
- Los cierres del II al VI dicen «El N se abre con tu próxima clase.»: con F-02 queda siempre cierto.

Las capturas de `capturas/` son del sketch (390×844), no de la app. Las de la app real están en `assets/` y se sacaron a mano: no hay script de captura en el repo.

</sketch_notes>

<code_context>

## Qué ya existe (resumen; el detalle está en los barridos de la sesión del 15-12)

**API**
- Marca vieja: se lee en `auth/routes.ts` (login ~805, `/me` ~1117), `campaigns/magic-link-service.ts` ~213, ficha del admin `members/routes.ts` ~818 y dos crons en `jobs/notification-cron.ts` (~262 y ~745). Solo la escribe `onboarding/service.ts` (`completeOnboardingV2`).
- `/onboarding/complete` exige las 5 respuestas con valores cerrados: no sirve para el camino nuevo. Ruta aparte.
- El comienzo: `modules/comienzo/` (3 rutas), 4 columnas en `member_profiles`, `comienzo.desde` en `tenant_settings`, +20 con candado en el ledger.
- Cola de avisos: `GET /communications/me/prompt` devuelve uno por apertura, orden fijo en `prompt-service.ts` ~150. Precedente de capacidad: `?pieces=1`.
- Fastify descarta en silencio los campos de más cuando el schema los prohíbe; `/auth/login`, `/auth/me` y `/onboarding/*` no declaran schema de respuesta (se les puede agregar campos); `comienzo/*` y `/me/prompt` sí (hay que declararlos).
- Gates al agregar: ruta nueva → `ENTRADAS_BASELINE` (663) y `test/tenant-manifest.ts`; tabla nueva → 150 / 5 / 155 en `test/db/tenant-tables.test.ts` y los dos tests de migración. ENUM nuevo → cuidado con los tests «termina en X».

**App**
- Guard: `router/guards.ts:68-128` (función pura) + `router/index.ts:27-53`. El cuestionario es una ruta de nivel raíz, sin el marco de la app.
- Arranque: `boot/auth.ts` (`runAuthBoot`), topes de 8 s, modo optimista con perfil «stale».
- Lo que salta solo vive en `layouts/MainLayout.vue`, con una compuerta compartida (consentimiento) y el aviso único del servidor (`useAvisosStore`).
- El comienzo: `ComienzoCard.vue`, `useComienzoStore.ts`, contenido en `modules/guia/comienzo-content.ts` y `empeza-aca-content.ts`, visor `GuiaPage.vue`. El método: `modules/anatomy/pages/GuiaHomePage.vue`.
- Fondo y tarjeta de vidrio del onboarding: `OnboardingBackground.vue` (lo que copian los sketches).
- Tests: 273 archivos, entorno `node`, sin jsdom (los componentes se testean como funciones puras o leyendo el `.vue`). No hay infraestructura de punta a punta en el repo.
- Sentry: sin usuario, sin etiquetas, sin versión.

**Admin**
- Avatar: columna y filtro en `AlumnosPage.vue`, insignia en `AlumnoDetailPage.vue`. Las respuestas del cuestionario no se muestran en ninguna pantalla. «Sin asistencia»: pestaña `inactivos` de `ReportesPage.vue`.

</code_context>

<deliveries>

## Entregas (cada una se prueba sola)

| # | Entrega | Qué se ve | Cómo se prueba sola |
|---|---|---|---|
| E0 | Red de seguridad: tests de cada puerta como funciona hoy; el CI corre los tests de la app; recorridos de las puertas de hoy con el Playwright local (F-05) | Nada | Todo verde SIN haber cambiado código |
| E1 | API del camino nuevo, apagada: migración, rutas, parámetro de capacidad, crons, candado del +5 | Nada | Tests de API + contrato de la app vieja verde; se puede desplegar sola |
| E2 | Archivo único de contenido | Nada | Test contra los 7 HTML |
| E3 | Reproductor de ping pong (las 47 pantallas) en una ruta de desarrollo | Nada en prod | Capturas contra las aprobadas |
| E4 | La entrada: guard nuevo + splash + fallar abierto | Splash (encendido) | Tests de cada puerta antes/después + punta a punta |
| E5 | Tarjeta con ping pongs (varios pendientes, F-02) + los II a VII saltan solos | Ping pongs | Tests de las reglas de P-12 y T-23 + recorrido |
| E6 | Registro por pantalla, versión de la app, Sentry, consulta diaria | Nada | Consulta corrida contra datos de test; evento de prueba en Sentry |
| E7 | Admin: «¿Qué no te funcionó?» en Sin asistencia y objetivo en la ficha. Sin pantalla de encendido (F-04) | Staff | Tests + captura |
| E8 | El método: 7 capítulos sin preguntas, rutas y formatos (F-03, T-24, T-25) | Oráculo | Tests + capturas para la revisión de Franco |

## Tabla decisión → requisito → test (semilla; el planificador la completa con el nombre de cada test)

| Decisión | Requisito | Test |
|---|---|---|
| R-01, T-12 | REQ-01 Con el estado desconocido, el guard nunca manda al cuestionario | Unitario del guard, una fila por puerta |
| R-01, T-12 | REQ-02 Si falla ofrecer el splash, cargar el contenido o dibujar una pantalla → Mi Templo y paso I en la tarjeta | Unitario por causa (red, 500, 401, tope de tiempo, excepción) + punta a punta con la API cortada |
| R-01, T-10 | REQ-03 El splash se ofrece una sola vez; cerrarlo a la mitad no lo repite ni traba | API + punta a punta (recargar a mitad del splash) |
| R-01, T-12 | REQ-04 Guardar respuestas y registrar pantallas nunca frena el avance | Unitario con las llamadas fallando |
| R-02, T-01, T-02, T-03 | REQ-05 Sin `camino=2`, cada ruta existente responde como hoy | `contrato-app-vieja.test.ts` (antes y después) |
| R-02 | REQ-06 La app nueva contra la API vieja (deploy en orden inverso) entra a Mi Templo | Unitario: campos nuevos ausentes |
| R-03, T-06, F-01, F-04 | REQ-07 Apagado o sin fecha → nadie nuevo entra al camino nuevo; encendido → entra quien abre por primera vez, sea cual sea su fecha de alta | API: matriz clave presente / ausente / inválida × fecha de alta |
| R-03, T-04, T-05 | REQ-08 Quien ya entró no vuelve al cuestionario al apagar | API + guard |
| R-03, T-07 | REQ-09 Los alumnos actuales con la tarjeta vieja la siguen viendo igual | API: elegibilidad por fecha, con los 40 casos tipo |
| P-03, P-13, F-02, T-23 | REQ-10 Saltear deja el paso en la tarjeta y no frena el siguiente; el N se habilita con N−1 clases | API, una fila por combinación de salteados |
| P-09, T-08, T-09 | REQ-11 +5 una vez, +20 una vez, con concurrencia y cruzando los dos caminos | API |
| P-12, T-11 | REQ-12 Un ping pong por día, después de la clase, cede ante los otros avisos | API de la cola de avisos, una fila por combinación |
| P-05, P-06, T-14 | REQ-13 Objetivo y «qué no te funcionó» se guardan y el staff los ve | API + admin |
| P-04, T-13 | REQ-14 Los crons alcanzan a quien entró por el camino nuevo | API (ya hay test de caracterización del antes) |
| R-04, T-18 | REQ-15 El contenido de la app es igual al de los HTML | Test de contenido contra HTML |
| P-11 | REQ-16 Cada pantalla se ve como la aprobada | Capturas a 390×844 contra `capturas/` |
| R-05, T-15 | REQ-17 Queda registro de mostrado, salteado, respondido y error | API + unitario |
| R-07, T-16, T-20 | REQ-18 Consulta diaria: alumnos que entraron y no llegaron a Mi Templo | Test de la consulta con datos sembrados |
| R-07, T-17 | REQ-19 Sentry lleva usuario, versión y etiquetas | Unitario del boot |
| R-07, F-05 | REQ-20 Cada puerta, de punta a punta, en la app real | Scripts con el Playwright local, corridos antes de cada push (no van al CI). Android que reinicia la app: se cubre recargando a mitad del splash; el reinicio nativo real no se puede automatizar acá |
| T-19 | REQ-21 El CI corre los tests de la app | El propio CI |
| P-14, F-03, T-24, T-25 | REQ-22 El método muestra los 7 capítulos sin preguntas, las rutas y los formatos usados en clase; leer ahí no suma al camino | API (ruta de solo lectura) + unitario + capturas |

</deliveries>

<deferred>

## Fuera de esta fase

- Borrar el cuestionario viejo y las láminas viejas (T-21).
- «¿Qué mejorarías de El Templo?» le sale a los nuevos en sus días 0 a 2, y el aviso de la mudanza sigue activo: quedan como están.
- El permiso del magic link que se pierde al reabrir (puerta 4): para el camino nuevo deja de importar; para el viejo queda igual.
- Directivas cortas para los profes sobre el alumno nuevo (hilo aparte).
- Lo que el profe veía del alumno de prueba (edad, trayectoria, dolor) deja de llegar para quien va por el camino nuevo, porque esas preguntas se sacaron (P-07). Hoy solo 80 de 808 personas de prueba lo tenían.

</deferred>

## Cambio del 16-12 (Franco): Aura del camino nuevo

Pedido de Franco el 16-12, con el resto de la fase ya hecho (plan extra 228-30). **Reemplaza los montos de P-09, T-08 y T-09**; el resto de esas decisiones (candados, una sola vez, cruce entre caminos) sigue igual.

- En el camino nuevo: **+1 de Aura al terminar cada ping pong** (los siete, una sola vez cada uno) y **+5 al completar los siete**. Total 12. Antes: +5 con el I y +20 con los siete.
- **La moneda del cierre muestra lo que de verdad se acreditó**: «+1» en cada cierre, «+6» en el que completa los siete (el +1 de ese ping pong más el +5) y sin moneda si no se acreditó nada (ya estaba cobrado). Nunca se muestra un monto que no se acreditó. Si la respuesta todavía no llegó, falló o tardó, el cierre se dibuja sin moneda (con su lugar reservado) y el alumno sigue igual.
- Saltear no cuenta como completar. Leer en El método no da Aura ni muestra moneda.
- **Los caminos viejos no cambian**: el cuestionario viejo sigue dando +5 (`AURA_AMOUNTS.onboarding`) y El comienzo viejo +20 (`AURA_AMOUNTS.comienzo`), porque la app de las tiendas muestra esos montos. Los candados entre caminos se conservan: quien ya cobró el +5 del cuestionario viejo no cobra el +1 del ping pong I; quien ya cobró el +20 de El comienzo viejo no cobra el +5 de los siete.
- Los sketches 063 y 069 dicen «+5» y «+20» en el cierre y los otros cinco no tienen moneda: eso ya no manda. El test contra los HTML lleva una excepción explícita y acotada al campo `coin` de los cierres.
