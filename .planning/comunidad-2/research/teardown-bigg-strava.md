# Teardown de comunidad: BIGG y Strava

Fecha de la investigación: 2026-11-26. Idioma: español. Todo lo marcado NO VERIFICADO no se pudo confirmar en una fuente primaria.

## 0. Cómo leer este informe

Etiquetas de fuente:
- [P] primaria: ficha de tienda, centro de ayuda oficial, sitio oficial, términos legales, nota de prensa de la propia empresa, documentación para desarrolladores.
- [R] reseña de usuarios en tienda (se cita fecha, estrellas y versión).
- [S] secundaria: prensa independiente o nota que reproduce declaraciones de la empresa.
- [M] marketing de la empresa (es primaria en cuanto a "lo que dice", pero NO es evidencia de que funcione).

Cómo se obtuvo el material crudo (para que puedas auditarlo):
- App Store: API pública `itunes.apple.com/lookup` (descripción, nota, cantidad de ratings, notas de versión) y feed RSS de reseñas. Esto devuelve solo reseñas escritas (BIGG: 106 en 6 tiendas, 88 de Argentina; Strava US: 987).
- Google Play: pedido directo a la ficha (HTML) y a su endpoint de reseñas (BIGG: 180 reseñas escritas en es-AR, de 2020-04 a 2026-09; Strava: 1.600 en inglés EE.UU.).
- Centro de ayuda de Strava: HTML de `support.strava.com/en-us/articles/...` leído directamente (sin resumen automático).
- Los archivos crudos están en `/tmp/claude-1000/-home-franco-projects-el-templo/53b85a75-66cd-4fe4-8e76-7dac3165927c/scratchpad/raw/` (`bigg_reviews.json`, `play_bigg_reviews.json`, `strava/`).
- Reddit: NO consultado. La herramienta de búsqueda bloquea el dominio y la lectura directa devuelve el muro de login. Las citas de "r/Strava" que aparecen en prensa son de segunda mano.
- Instagram de BIGG: solo se pudo ver bio, seguidores y títulos de historias destacadas. Sin epígrafes de posts.
- Centro de ayuda de la comunidad de Strava (`communityhub.strava.com`): exige login. Lo que cito de ahí viene de extractos de buscador (marcado).

---

# PARTE A. BIGG (prioridad 1)

## A.1 Qué app(s) usan los socios y quién la desarrolla

Hechos verificados:

| Dato | Valor | Fuente |
|---|---|---|
| Nombre en tiendas | "BIGG" (id Android/iOS `fit.bigg.app`) | https://apps.apple.com/ar/app/bigg/id1503408706 , https://play.google.com/store/apps/details?id=fit.bigg.app |
| Publicador | "Bigg Fit LLC" (iOS: sellerName; Play: "BIGG FIT LLC", domicilio en Hollywood, Florida, EE.UU.; teléfono con característica +54 11) | https://itunes.apple.com/lookup?id=1503408706&country=ar [P]; ficha de Play (ver URL anterior) [P] |
| Segunda app | "BIGG BETA" (`fit.bigg.uatapp`) publicada en Play por el mismo desarrollador. Indicio de un canal de pruebas público propio | https://play.google.com/store/apps/developer?id=BIGGFIT [P] |
| Lanzamiento | 2020-03-21 en iOS; 2020-03-27 en Play. Nació como "BIGG at Home" una semana después de empezar la cuarentena | App Store lookup [P]; https://infonegocios.com.py/infodeportes/cadena-de-gimnasios-bigg-ofrece-app-para-entrenar-desde-casa (2020-04-21) [S] |
| Versión actual | 1.2.62 (2026-10-31), 25 versiones listadas desde 1.2.19 (2024-12-06) | App Store (historial de versiones en la ficha) [P] |
| Nota | iOS Argentina: 4,90 con 6.044 ratings. Google Play: 3,06 con 431 ratings (histograma crudo 162/33/29/16/184; el orden 1 a 5 estrellas es inferido) y "100.000+" descargas | lookup [P]; ficha de Play [P] |
| Precio | Gratis en tiendas, sin compras dentro de la app. La web dice que es "para socios" | App Store [P]; https://bigg.fit/app/ [P] |
| Quién la construye | NO VERIFICADO si es equipo propio o proveedor. Pistas: (1) una nota de Indomito, en primera persona, dice "App desarrollada por nosotros y premiada internacionalmente" (el vínculo del autor con BIGG no está verificado); (2) existe un canal BETA propio; (3) el dominio `api.bigg.fit` figura en el HTML de bigg.fit. No encontré nombre de proveedor externo | https://indomito.com.ar/bigg-el-nuevo-concepto-innovador-de-entrenamiento/ (2023-05-31) [S]; HTML de https://bigg.fit/ [P] |
| Sistema de gestión de socios | Es un sistema aparte: `socios.bigg.fit` tiene solo "Reservas", "Datos personales" y "Cambiar contraseña". Una reseña de 2024-01-15 dice que soporte respondía que "están migrando de sistema" | https://socios.bigg.fit [P]; reseña iOS AR 2024-01-15, 1 estrella, v1.2.08 [R] |
| Integración con Wellhub | Las sedes se venden en Wellhub y piden reservar "en nuestra app". Reseñas: "no me deja ingresar con Gympass" | https://wellhub.com/es-ar/search/partners/bigg-puerto-madero-quartier-del-bajo/ [P]; Play 2023-07-14 [R] |

Es decir: hay UNA app para socios (más una BETA). No existe app de comunidad separada. La comunidad vive dentro de esa app, en el sitio, en Instagram (306 mil seguidores, https://www.instagram.com/bigg.fit/ [P]) y en la sede.

## A.2 Qué es BIGG (contexto verificado)

- Cadena fundada en 2013 en Buenos Aires, sede central Ayacucho 1240 (CABA), "más de 70 sedes en 10 países", modelo franquicia boutique fitness: https://bigg.fit/about/ [P]. El mapa de bigg.fit/locations lista 63 sedes (cuenta propia sobre el HTML). Ver también https://bigg.fit/franquicias/ [P] (inversión de USD 180.000 a 300.000; "KPIs en tiempo real" para franquiciados).
- Método "BIGG Life Change": clases grupales de 60 minutos, 4 bloques de ~10 minutos, "grupal con objetivos individuales". La app recomienda "los 4 bloques que vas a hacer en el día" según tu objetivo: https://bigg.fit/about/ y https://bigg.fit/ [P]. La app ofrece "más de 40 entrenamientos por día" y "más de 400 bloques": https://bigg.fit/app/ [P].
- Origen: box de CrossFit. Una nota promocional dice que fueron "los primeros de la región" en llegar a dos Games consecutivos: https://highxtar.com/en/creative-community-now-trains-together-at-bigg/ (2023-08-28; nota de una comunidad creativa que entrena ahí, tono publicitario) [S].
- Cifras: 11 mil socios y más de 60 gimnasios (Indomito 2023 [S]); la app tenía 20.000 usuarios activos en Argentina y 1.500 en Paraguay en abril 2020 (Infonegocios [S]). No hay cifra reciente de socios en fuente verificada.
- Pilares declarados en la página de la sede Palermo: "FUN, FITNESS y PERFORMANCE. En ese orden. Así que primero buscamos que te diviertas y disfrutes sociabilizar, segundo que logres sentirte y verte saludable y en tercer lugar que mejores tu rendimiento físico." https://bigg.fit/palermo/ [P]. Esto es lo más cercano a una declaración de filosofía de comunidad y contradice a un modelo de ranking competitivo.

## A.3 Inventario de mecánicas de comunidad en BIGG

Resumen de lo que SÍ está documentado, con grado de detalle:

| Mecánica | Existe | Evidencia | Detalle verificado |
|---|---|---|---|
| Reserva de clase con cupo | Sí | Alta [P] | Ver ficha 1 |
| Ver cuánta gente está anotada | Sí (probable) | Baja [R] | Una reseña dice que "funciona mal la parte de ver cuánta gente ya hay anotada" |
| Nombre visible a otros que entrenan en el mismo tiempo y lugar | Sí | Alta [P] | Cláusula 5 de los términos de la app |
| "BIGG Friends": amigos dentro de la app y compartir bloques | Sí desde 2025-03 | Media [P]+[R] | Notas de versión y una reseña |
| Programa de referidos | Sí desde 2024-12 | Baja: existencia sí, reglas NO VERIFICADAS | Solo nota de versión 1.2.20/1.2.21 |
| "Eventos exclusivos" | Sí desde 2025-10 | Baja: reglas NO VERIFICADAS | Solo nota de versión 1.2.34/1.2.37 |
| Mensajes con el coach dentro de la app | Sí | Media [P]+[R] | FAQ + reseñas |
| "Biggverse" (sección de la app) | Sí en 2023 | Muy baja | Una reseña. No sé qué es |
| Home con hábitos y wearables | Posible, 2025-10 y 2026-09 | Muy baja | Nota de versión "Nuevo Home" + una reseña de Play |
| Ranking, leaderboard, puntos, insignias, niveles, desafíos, rachas, feed público, kudos, clubes, resumen anual | NO ENCONTRADO | Ver A.7 | Ausencia en ficha, web, FAQ, términos, notas de versión y reseñas |

### Ficha 1. Reserva de clase = columna vertebral de la comunidad presencial

- Regla exacta: las sesiones se usan "bajo reserva previa", la reserva se hace "únicamente" por la app, se puede reservar con 1 o 2 días de antelación según la sede, hasta el instante de inicio si hay cupo; se puede cancelar hasta 2 horas antes, después se la considera "usada"; las canceladas a tiempo se recuperan "durante el periodo de validez": https://bigg.fit/terminos-y-condiciones (punto 8, actualizado 19/05/2022). OJO: esas condiciones nombran a la sociedad española "GESTIÓN DEPORTIVA Y WELLNESS S.L." (la de España). Las condiciones argentinas no las pude ver. [P]
- Llegar tarde: sin penalidad, "te incorporás a la clase en el punto donde está": https://bigg.fit/faq/ [P]. No existe pago por clase suelta; el mínimo es mensual "para generar un hábito real": ídem.
- Reservar incluye elegir de antemano los bloques: "Planificá y elegí tus bloques de entrenamiento de antemano": https://bigg.fit/app/ [P].
- Conducta que busca: compromiso previo (el lugar y la rutina quedan fijados), asistencia, y ocupación balanceada de la sede.
- Quién queda afuera / quejas:
  - "solo tenés un día para reservar y armar la rutina, no está nada bueno" (Play 2026-06-11, 1 estrella, v1.2.50) [R]
  - "Los domingos no te deja reservar para el lunes" (Play 2025-10-19, 1 estrella) [R]
  - "Se cuelga a las 00 cuando querés reservar un cupo. Luego, cuando te deja está todo ocupado" (Play 2021-04-19, 4 votos) [R]
  - "No entiendo para qué complicaron con más pasos algo tan simple como la reserva. UX 0" (iOS AR 2022-07-19, 1 estrella, v1.1.87) [R]
  - "Se perdieron los bloques guardados como favoritos... Y funciona mal la parte de ver cuánta gente ya hay anotada. Hay algunos que elegimos horarios poco concurridos y eso también es importante." (iOS AR 2025-10-14, 3 estrellas, v1.2.37) [R]. Dato de producto: hay socios que usan "cuánta gente hay" para elegir clases tranquilas; es una función social de baja visibilidad que importa.
- Costo de operarlo: la reserva es obligatoria, así que el equipo debe sostener cupos y reglas por sede. Los fallos del sistema aparecen como el primer motivo de queja.
- Gratis/pago: incluida en la membresía mensual. [P]

### Ficha 2. Nombre visible entre quienes comparten clase (perfil público mínimo)

- Regla exacta: "Para mejorar la experiencia de entrenamientos grupales y comunidad deportiva, la Aplicación podrá exhibir el nombre del Usuario a los restantes usuarios con quienes comparte el entrenamiento en determinado tiempo y lugar." https://bigg.fit/tycappbigg (cláusula 5) [P].
- Qué datos de perfil se piden al registrarse: nombre, apellido, correo, móvil, foto, documento, peso, estatura "etc." (cláusula 6, mismo enlace) [P]. No dice cuáles se muestran a otros socios.
- Edad mínima de uso de la app: 16 años (cláusula 5). La FAQ de entrenamiento dice que se puede entrenar desde los 14 con consentimiento de tutores: https://bigg.fit/faq/ [P]. Contradicción interna entre las dos reglas (un menor de 14 a 15 puede entrenar pero no usar la app).
- Privacidad y opt-out: la cláusula no ofrece opt-out. Solo hay derecho de oposición al marketing y de "retiro o bloqueo de su nombre de los bancos de datos" pedido "personalmente en la oficina comercial" (cláusula 13). Una reseña de Play pregunta "¿como hago para eliminar mi perfil?" (2026-08-19, 1 estrella) y no hay respuesta pública [R]. Las condiciones de gimnasio restringen el uso de móviles y cámaras en vestuarios y reservan a BIGG el derecho a fotografiar y filmar para uso "promocional": https://bigg.fit/terminos-y-condiciones (6.13 y sección de datos) [P].
- Moderación: la cláusula 9 prohíbe acosar y suplantar y habilita bloqueo o baja de cuenta. No hay herramienta de reporte documentada.

### Ficha 3. "BIGG Friends" (amigos + compartir bloques)

- Regla exacta: notas de versión 1.2.24/1.2.25 (2025-03-03 y 2025-03-05): "Compartí bloques con tus BIGG Friends / Nuevos planes y objetivos disponibles / Reemplaza los ejercicios de los bloques por variaciones". Fuente: historial de versiones en https://apps.apple.com/ar/app/bigg/id1503408706 [P]. La web ya decía antes: "encontrar amigos con quienes entrenar y conectar con nuestra comunidad": https://bigg.fit/app/ [P]. Alcance exacto, privacidad, cómo se agrega un amigo y qué ve el amigo: NO VERIFICADO.
- Conducta que busca: entrenar acompañado y coordinar horario (inferencia, no está declarado).
- Qué se quejan: "Friend feature is bs, plus you can't unfriend people." (iOS US 2026-09-20, 2 estrellas, v1.2.51) [R]. Es la única reseña que lo menciona, pero señala un hueco de privacidad concreto: no se puede deshacer una amistad. Otra reseña (2025-09-18, 5 estrellas) pide poder cambiar un ejercicio por otro similar [R], seis meses después de que la v1.2.24 anunciara "variaciones" de ejercicios: o no la encontró o no cubre su caso (NO VERIFICADO).
- Qué les encanta: NO encontré reseñas que elogien la función de amigos.
- Gratis/pago: incluida.

### Ficha 4. Programa de referidos y eventos exclusivos

- Referidos: v1.2.20 y 1.2.21 (2024-12-11 y 12-12) dicen "Programa de referidos" y nada más [P]. Premio, topes, quién valida: NO VERIFICADO. Contexto: el formulario de franquicias de bigg.fit pregunta "¿Cómo nos conociste?" con opciones "Referido" y "Usuario de BIGG" [P], lo que sugiere que referir es un canal real de captación, pero eso no explica la mecánica en la app.
- Eventos exclusivos: v1.2.34/1.2.37 (2025-10-06/11): "Nuevo Home / Eventos exclusivos / Nueva programación para complementar con tu deporte" [P]. Quién confirma asistencia, qué se premia: NO VERIFICADO.
- Evento comunitario presencial documentado (nota promocional): en San Lorenzo (Salta) hacen "trekking en las Yungas", actividades al aire libre, cumpleaños de socios, yoga semanal y clases con DJ en vivo (Indomito, 2023-05-31) [S]. También se menciona, sin detalle, "juegos de entrada en calor" y charla social en las clases (HighXtar) [S].
- Premio a la fidelidad: un directivo para Paraguay dijo "Nosotros premiamos a nuestros usuarios", y lo concreto es que los socios antiguos pueden pasar a paquete anual y hay pases multisede y débito automático (Infonegocios 2021-07-06) [S]. No hay canje de merchandising ni puntos verificados. Una nota de 2026 no menciona programa de lealtad (NoticiasD) [S].

### Ficha 5. El coach como motor de comunidad (no la app)

- Regla exacta: "Desde tu primera clase contás con un coach asignado que sigue tu progreso y personaliza tu entrenamiento. A través de la app BIGG podés ver tu historial, ajustar objetivos y comunicarte con tu coach." https://bigg.fit/faq/ [P]. El pase mínimo "incluye el seguimiento de un coach asignado" (ídem).
- En la primera clase el coach "evalúa tu condición física y adapta el entrenamiento" (ídem). La nota NoticiasD (2026-05-14) los llama "motores de adherencia" (opinión de nota promocional, sin datos) [S].
- Qué ve el coach: NO VERIFICADO (la web habla de "ver tu historial" para el socio, nada sobre el panel del coach). Lo único dicho en la web de franquicias es "herramientas de gestión online. KPIs en tiempo real" para la franquicia: https://bigg.fit/franquicias/ [P].
- Qué se quejan: "No se ven ni se pueden responder los mensajes de los coach" (iOS AR 2024-05-14, 1 estrella, v1.2.09); "los mensajes de los entrenadores no llevan a la bandeja al momento de ser enviados" (Play 2025-06-26); "Debería poder cambiar mi entrenador si cambio el horario de entrenamiento" (Play 2024-10-17) [R]. Es decir: el coach asignado se vuelve fijo aunque cambie el horario, y el canal de mensajes se rompió al menos dos veces.
- Qué les encanta (reseñas, no opinión de marketing): "la calidad de los coach es la mejor, siempre están para ayudarte a mejorar" (iOS AR 2025-06-10, 5 estrellas); "lo mejor de todo es la atención personalizada de los profesores que están pendientes de vos permanentemente" (iOS AR 2020-03-26, 5 estrellas); "Siempre cuidando que la elección de los módulos sean acordes... usando creatividad para cambiar algún ejercicio que se adecue a esta Sra de 51 años" (iOS AR 2023-02-07) [R]. La web destaca testimonios de socios de 62 y 64 años que se sienten integrados: https://bigg.fit/ [M].
- Contra-evidencia: "los profes te dan bola cuando quieren" (iOS AR 2025-05-25, 1 estrella) [R].

### Ficha 6. Objetivos, bloques elegibles y registro personal (el "juego" de BIGG es personal, no social)

- Regla: el socio fija un objetivo; la app recomienda 4 bloques por clase entre 40+ opciones diarias; hay bloques favoritos guardados, historial y registro de pesos: https://bigg.fit/about/ , https://bigg.fit/app/ , reseña iOS AR 2025-09-18 ("El registro de los pesos me parece una función muy buena pero que está muy oculta") [P]+[R].
- Onboarding de la app (primeros días): la reseña iOS AR 2024-11-06 (3 estrellas, v1.2.17) dice: "Faltan cosas como un first time use en vez de que la recepcionista esté explicando cosas básicas. No se entiende bien la primera vez el tema de los objetivos y requiere ser explicado." Otra, iOS ES 2023-07-13: "me gustaría que fuera más intuitivo... seleccionar qué quiero trabajar (costas, imborrables, barriga)". La FAQ solo habla de la clase de prueba gratuita y de la evaluación del coach en la primera clase [R]+[P].
- Quién queda afuera: sin ranking acumulado no hay "10% de arriba". El riesgo declarado en reseñas es otro: rutinas atadas al día de la semana ("estaría bueno que las rutinas no sean por día de semana, sino por progreso del usuario", Play 2025-06-26) y falta de seguimiento ("Sólo puedo ver la rutina pero no la puedo registrar", Play 2025-08-20) [R].
- Wearables y registro: pedidos de Apple Watch (iOS AR 2024-07-10 y 2024-12-05) y un elogio a "integración de hábitos y wearables" tras el nuevo Home (Play 2026-09-13, 5 estrellas, v1.2.51) [R]. Una sola reseña lo confirma; NO VERIFICADO en fuente primaria.

## A.4 Cronología de BIGG (funciones y retrocesos)

| Fecha | Evento | Fuente |
|---|---|---|
| 2020-03 | Lanzamiento de "BIGG at Home" como "complemento exclusivo para nuestros socios", rutinas con video, cronómetro, rutinas por objetivo, posibilidad de contactar a un profesor | Infonegocios 2020-04-21 [S]; App Store [P] |
| 2020-04/05 | Para NO socios era de pago; reseñas de 1 estrella con ARS 3.467 a 3.800 por mes ("No avisan q hay que pagar!", 134 votos; "3500 para una app", 129 votos). Pico de rechazo | Play, 2020-04 a 2020-06 [R] |
| 2020-12 | v1.4 en iPhone: pantalla en blanco al abrir el perfil | iOS AR 2020-11/2021-01 [R] |
| 2021 | Quejas masivas de consumo de datos al ver videos (hasta "1 gb por clase", 20 votos) y programación de "BIGG Equipped" que falla | Play 2021-04 a 2021-10 [R] |
| 2022-05-19 | Última actualización de las condiciones de compra (España) | https://bigg.fit/terminos-y-condiciones [P] |
| 2023-10 | Alguien menciona la sección "Biggverse" como lo mejor y pide que sea más fácil llegar | iOS AR 2023-10-18, 4 estrellas, v1.2.02 [R] |
| 2024-12-11/12 | "Programa de referidos" | notas de versión 1.2.20/1.2.21 [P] |
| 2025-03-03/05 | "Compartí bloques con tus BIGG Friends", variaciones de ejercicios, nuevos planes y objetivos | notas de versión 1.2.24/1.2.25 [P] |
| 2025-10-06/11 | "Nuevo Home", "Eventos exclusivos", programación complementaria para otros deportes | notas 1.2.34/1.2.37 [P] |
| 2025-10 a 2025-12 | Retroceso: reseñas de rediseño roto: se perdieron "bloques guardados como favoritos", reproductor de ejercicios dañado ("echaron a perder el reproductor", 4 votos, Play 2025-10-14), el cronómetro HIIT "no termina nunca", no se puede cambiar objetivo ("Vuelvan a la anterior", iOS AR 2025-11-09), "algo salió mal" | Play/iOS 2025-10 a 2025-12 [R] |
| 2026-02 | "Old App was much better": más toques para ver el video de cada ejercicio y se quitó el modo oscuro (iOS US 2026-02-11, 3 estrellas); "Pongan color oscuro" (iOS AR 2026-03-04) | [R] |
| 2026-06 a 2026-10 | Seis versiones más (1.2.48 a 1.2.62), todas con "Mejoras en performance, corrección de bugs". Reseñas: "se abre y se cierra durante la clase, perdiendo todo lo que se armó" (iOS AR 2026-06-12) | [P]+[R] |

Lectura: el producto agregó funciones sociales livianas (amigos, referidos, eventos) y su historial de retrocesos es de estabilidad y de rediseños que borraron datos del socio (favoritos), no de funciones de comunidad quitadas o puestas detrás de pago. No encontré ninguna función de comunidad que BIGG haya retirado. NO VERIFICADO que haya existido alguna.

## A.5 Conexión con lo que pasa en la sede

Buscado y NO encontrado en fuentes verificables: pantallas en el salón con ranking en vivo, pulseras o sensores de frecuencia cardíaca, competencias entre sedes, tableros por sede. Resultado de búsqueda dirigida (Polar, Myzone, Whoop, pantallas, tablets): cero menciones de BIGG. La única referencia de competencia es Hyrox, descrito como "puerta de entrada a la competencia", sin detalles (NoticiasD 2026-05-14, [S]).

Lo que SÍ conecta app y sede (verificado):
- La app muestra la programación del día por sede y las reservas; la página de cada sede dentro de la app lista el equipamiento: https://bigg.fit/faq/ [P].
- La clase presencial y la app comparten el objetivo del socio entre sedes: "el sistema mantiene las metas del socio en todas las sedes" (NoticiasD [S]) y pases multisede RED BIGG: https://bigg.fit/ [P].
- La sede publica en Instagram; las historias destacadas se llaman "BIGG App", "BIGG Class", "Clase de prueba", "Bloques", "10 años BIGG": https://www.instagram.com/bigg.fit/ [P].

## A.6 Primer mes del socio nuevo (verificado)

1. Clase de prueba gratuita, reservable por app o en recepción: https://bigg.fit/faq/ [P].
2. En la primera clase el coach evalúa la condición y asigna coach: ídem.
3. Elegir objetivo y recibir bloques recomendados: https://bigg.fit/ [P].
4. La reseña de 2024-11 indica que la explicación de la app la hace la recepcionista y no la app misma [R].
5. Reglas comerciales que condicionan el primer mes: una reseña de Uruguay (iOS UY 2026-11-19, 3 estrellas, "Peseteros") dice que tras "2 clases de prueba" le pidieron número y clave de tarjeta por WhatsApp y que firmó un contrato de débito automático por 6 meses [R]. Es un testimonio único, pero apunta a que la presión comercial del primer mes es un punto de fricción. Las condiciones dicen: abono mensual "sin permanencia" o 6 meses "con permanencia", y baja que debe pedirse "del 1 al 10 del mes anterior": https://bigg.fit/terminos-y-condiciones y https://bigg.fit/tycappbigg (cláusula 12) [P].

No hay evidencia de misiones, rachas, ni insignias de bienvenida.

## A.7 Lo que NO tiene BIGG (afirmación con su base)

Declaración: no encontré en ninguna fuente primaria de BIGG (ficha iOS y Android, página de la app, FAQ, about, términos de la app, términos de gimnasio, notas de versión de 25 versiones, 106 reseñas iOS y 180 de Play) mención de: ranking o leaderboard, puntos, niveles, insignias o trofeos, desafíos o retos, rachas, feed de actividad, kudos o reacciones, clubes o grupos, resumen anual, canje de recompensas por uso, ni pantallas de ranking en sede. Ausencia de evidencia no es evidencia de ausencia (la app es de socios y no tiene demo pública), pero cualquiera de esas funciones habría generado al menos una reseña o una nota de versión, y no hay ninguna.

Qué dicen las propias palabras de la marca sobre por qué: "En BIGG el foco no está en contar calorías sino en generar un hábito de entrenamiento real y sostenible": https://bigg.fit/faq/ [P]; "primero buscamos que te diviertas y disfrutes sociabilizar": https://bigg.fit/palermo/ [P].

## A.8 Evidencia de que funciona (BIGG)

- Nota 4,9 en App Store Argentina (6.044 ratings) frente a 3,1 en Google Play (431). El sitio escribe "4.9★ en App Store y Google Play" (https://bigg.fit/faq/): ese número no es verdadero para Play. Dato de marketing inflado. [P] vs [P]
- Retención, asistencia o crecimiento atribuido a la app: NO VERIFICADO. No hay cifra publicada.
- Datos de escala: 60+ sedes y 11 mil socios (2023) [S]; 70+ sedes (2026) [P]. No se puede deducir efecto de la comunidad.
- Evidencia indirecta: testimonios de socios de 62 y 64 años; "en vez de buscar excusas para faltar al lugar, espero con ganas la hora de ir": https://bigg.fit/ [M]. Es marketing.

## A.9 Gratis o de pago (BIGG)

Para socios, incluida. Para no socios fue de pago en 2020 (reseñas) y hoy la web la presenta como solo para socios. Las reseñas piden una modalidad de pago para exsocios ("les falta sacar una modalidad de pago para quienes ya no pueden ir a la sede", iOS CL 2023-01-04; "Why not make it for everyone", iOS ES 2024-11-04) [R].

---

# PARTE B. STRAVA

## B.1 Qué es, en números oficiales

- Estrategia declarada por la empresa en diciembre 2025: lo que "sigue lo más accesible posible" es "subir actividades, encontrar tu comunidad, compartir y dar kudos"; lo que se vuelve suscripción son "los insights y el storytelling, incluyendo Year in Sport y las tarjetas de estadísticas mensuales": declaración de Strava reproducida por https://road.cc/content/news/strava-year-sport-now-only-subscribers-317425 (2025-12-23) [S con cita de la empresa].
- Escala (nota de la empresa, no auditada): "más de 195 millones de usuarios en más de 185 países" (notas de 2026-03 a 2026-05 citadas por búsqueda; la de 2026-01-09 decía 180 millones). Apps: iOS EE.UU. 4,81 con 382.227 ratings, versión 491.0.0 de 2026-11-25: https://itunes.apple.com/lookup?id=426826309&country=us [P].
- Strava presentó confidencialmente un borrador de S-1 en febrero 2026 (según Forge Global): https://forgeglobal.com/insights/strava-upcoming-ipo-news/ [S]. No hay S-1 público verificado, por lo tanto no hay cifras auditadas de suscriptores ni retención.
- Descripción de la ficha de App Store: "Strava makes fitness tracking social", "Build a support network", "Join and create challenges - join millions in monthly challenges to chase new goals, collect digital badges and stay accountable", "Embrace the unfiltered - your feed on Strava is filled with real efforts from real people", "Whether you're a world-class athlete or a total beginner, you belong here": https://apps.apple.com/us/app/strava-run-bike-walk/id426826309 (texto leído vía lookup) [P/M].

## B.2 Fichas por mecánica (Strava)

### Ficha S1. Kudos y comentarios

- Regla exacta: pulgar arriba a una actividad, publicación, logro o hito de desafío; no se puede deshacer ni borrar ("no takebacks"); se ve quién dio kudos; se gestiona la notificación en ajustes: https://support.strava.com/en-us/articles/15402054-what-is-kudos [P]. Comentarios y menciones: https://support.strava.com/en-us/articles/15402008-how-do-i-give-and-receive-comments-on-strava [P].
- Conducta que busca: circuito disparador (subís una actividad) → acción (un seguidor da kudos) → recompensa social inmediata (notificación) → vos devolvés kudos (reciprocidad). Es un circuito de reconocimiento entre pares sin puntaje.
- Quién queda afuera: quien tiene pocos seguidores recibe pocos kudos. Reseña de broma-que-no-lo-es: "I would do anything to achieve just one Strava kudo" (iOS US 2026-11-21, 5 estrellas) [R]. Hay un mecanismo para evitar la competencia pura: la tarjeta "Social Competition" de Month in Sport empareja con 1 o 2 seguidores mutuos cuyas métricas estén dentro de 30% de las tuyas (ver S8).
- Privacidad/opt-out: quién puede ver tus actividades (Everyone/Followers/Only You) define quién da kudos. Se pueden silenciar y bloquear atletas: https://support.strava.com/en-us/articles/15402163-how-do-i-manage-my-followers-and-block-athletes-on-strava [P].
- Qué se quejan: "foolish ideas such as permanent kudos" (Play 2026-10-14, 2 estrellas) [R]; "I don't need suggestions for who to follow, what groups to join... why can't the feed be sorted by recency?" (iOS US 2025-02-17, 2 estrellas) [R].
- Qué les encanta: "Love how u can keep up on friends" (iOS US 2026-11-20); "serves me even better for keeping up with friends and family who walk, run, swim" (iOS US 2026-10-20); "Really no other app is this social, in my circle" (iOS US 2026-10-31, 3 estrellas) [R].
- Costo de operarlo: moderación y spam (ver S11).
- Evidencia: Strava informa 14 mil millones de kudos en 2025 (+20% interanual): https://www.runninginsight.com/movement-is-in-running-is-cool-and-community-rules [S de la nota de la empresa de 2025-12-02]. Eso es volumen, no efecto causal. Estudio de Radboud: 329 miembros de cinco clubes neerlandeses, quienes recibían más kudos corrían más y quienes tenían kudos apagados corrían menos; en 4 de 5 clubes pesó más la influencia de pares que los kudos; limitaciones: solo clubes holandeses, posible sesgo: https://runningmagazine.ca/?p=91520 [S, no leí el paper original]. Otro estudio (Minnesota, `JAIS`) estimó +5% de frecuencia semanal al ver un kudos pero NO era Strava y el efecto decaía a los ~10 meses [S, vía búsqueda; no verificado en el original].
- Gratis o pago: gratis. La empresa afirma que seguirá "lo más accesible posible" (nota road.cc arriba).

### Ficha S2. Segmentos y leaderboards (el ranking "clásico")

- Regla exacta: cada segmento tiene un ranking de atletas que recorren esa traza GPS, por tipo de actividad (una carrera solo se compara con carreras). Para figurar hay que tener la actividad en "Everyone": https://support.strava.com/en-us/articles/15401921-segment-leaderboard-guidelines [P] y https://support.strava.com/en-us/articles/15401987-how-do-my-activity-privacy-controls-work-on-strava [P]. Segmentación: general, mujeres, por seguidores, por clubes, por período, por edad y peso (filtros), pero los filtros son de suscriptor: https://support.strava.com/en-us/articles/15402044-what-features-are-included-in-a-strava-subscription [P].
- Conducta que busca: competencia asincrónica con extraños por tramo ("quiero ese KOM/QOM"), repetición de rutas conocidas, subir actividades públicas.
- Quién queda afuera: el 90% que no está en el top 10. Qué hizo el producto: (1) filtros por edad, peso, seguidores, clubes y período (de pago); (2) Local Legends (S3); (3) Social Competition mensual (S8). Reseña que describe el efecto: "Seeing where I ranked on a segment of a trail was awesome and fun, even motivated me to work harder to get a better time and beat the person above me. Now everything... is behind..." (iOS US 2023-11-25, 1 estrella) [R]. También: "All this app can do (unless you pay for it) is track your daily times and show you how far behind from the top ten you are" (iOS US 2020-08-15, 1 estrella) [R].
- Privacidad/opt-out: público por defecto (Actividades: Everyone) y los rankings son visibles incluso para quien no tiene cuenta: "anyone on the internet may be able to see your placement on leaderboards": https://support.strava.com/en-us/articles/15401763-your-privacy-defaults-when-you-create-a-strava-account [P]. Salida: poner la actividad en Followers u Only You (sale del ranking público, de desafíos y de rankings de clubes).
- Qué se quejan: trampa y mala clasificación: "The USP of Strava is the segment leaderboards, sadly there are thousands of users either cheating or incorrectly assigning the correct activity type" (Play 2026-11-18, 1 estrella); "The algorithm has flagged three of my rides so far as e-bike rides when I rode with a group of 20" (Play 2026-07-10, 1 estrella); "If u don't have a fancy activity tracker prepare to have your efforts excluded!... All their efforts are flagged and excluded" (Play 2026-11-15, 1 estrella); los parques de bicicletas por gravedad sufren auto-flag por remonte (iOS US 2026-06-21) [R].
- Costo de operarlo (esto está muy documentado): corren todas las actividades por un algoritmo de machine learning para detectar errores; una actividad puede ser marcada (flag) por detección automática o por otro atleta, y las marcadas "no aparecen" en el ranking; el atleta resuelve cambiando tipo de actividad, recortando o pasando a Followers: https://support.strava.com/en-us/articles/15401755-how-do-i-resolve-an-activity-flag-on-strava [P]. En un reajuste, el sistema "auto-flagging" mejorado redujo 33% los esfuerzos imposibles en rankings de ciclismo ("33% isn't 100%"), se eliminaron 610.000 segmentos duplicados y aparecieron los "verified segments": https://support.strava.com/en-us/articles/15401612-segment-updates-verified-segments-decluttering-and-leaderboard [P]. Sanción: "repeated actions that don't follow these guidelines can result in some action taken by Strava on the offending account", subir GPS manipulado puede costar la cuenta: https://support.strava.com/en-us/articles/15401921-segment-leaderboard-guidelines [P].
- Evidencia de que funciona: NO VERIFICADO con datos de la empresa; solo reseñas y el hecho de que sea un ancla de pago.
- Gratis o pago: ver cronología. Desde 2020-05-18 los rankings completos y filtros son de suscriptor; el top 10 y tu puesto en logros siguen gratis (documentación para desarrolladores: https://developers.strava.com/docs/segment-changes/ [P]).

### Ficha S3. Local Legends (ranking por constancia, no por velocidad)

- Regla exacta: logro para quien completa un segmento MÁS veces en una ventana móvil de 90 días, sin importar el ritmo; solo cuentan actividades en "Everyone"; se descartan esfuerzos de más de 90 días y anteriores a la creación del segmento; se da una corona de laurel en la página del segmento y de la actividad; aplica a correr, bici, caminata, senderismo, esquí y snowboard; en Zwift solo segmentos seleccionados desde octubre 2021: https://support.strava.com/en-us/articles/15401751-local-legends [P]. Los suscriptores ven cómo se comparan contra el líder, el total, las mujeres y sus seguidores mutuos (ídem).
- Conducta que busca: repetición en el mismo lugar (suma volumen) y reemplazar la barrera "tenés que ser rápido".
- Quién queda afuera: quien no hace repeticiones del mismo tramo, quien tiene sus actividades privadas, menores de 18 (por defecto "No One": https://support.strava.com/en-us/articles/15401723-your-privacy-control-defaults-when-you-re-under-18-on-strava [P]). DC Rainmaker en el lanzamiento: "this is a trophy for iterative participation, not for hard efforts" y probó la regla: 26 vueltas a una subida en una hora le dieron la corona (https://dcrainmaker.com/2020/06/strava-legends-feature.html [S], 2020-06-10). Lectores: "It seems to encourage people to be compulsive rather than skillful" y preocupación por crear segmentos solo para ganar la corona [S].
- Privacidad/opt-out: es opt-out explícito: Ajustes > Controles de privacidad > Local Legends > "No One", o "Leave Local Legends" desde un segmento (al volver a entrar solo cuentan las actividades futuras): https://support.strava.com/en-us/articles/15401751-local-legends [P].
- Qué se quejan: correos de "ya no sos el Local Legend": "I CANNOT UNSUBSCRIBE WITHOUT DELETING MY ACCOUNT" (iOS US 2026-08-13, 2 estrellas). La ayuda oficial dice que SÍ se pueden desuscribir del email (misma URL de ayuda): discrepancia entre lo documentado y lo que vive el usuario [R] vs [P].
- Costo: corona recalculada por segmento; el lanzamiento fue por regiones "para refinar la función" (DC Rainmaker) [S].
- Evidencia de que funciona: no hay cifras de la empresa. Gratis para todos en el lanzamiento ("available to all Strava users (free and paid)"), con las gráficas y comparaciones para suscriptores [S/P].

### Ficha S4. Clubes (grupos) y su ranking semanal

- Regla exacta: un club puede ser público (entra cualquiera) o de invitación; los clubes de invitación NO son invisibles, solo requieren permiso; el ranking muestra a los miembros por distancia (club de un solo deporte) o tiempo (multideporte) de la semana actual y la anterior; "se reinicia el domingo a las 23:59 en la zona horaria del club"; "no guardamos datos históricos" salvo la semana pasada; en la web se ven los 100 mejores de la semana y en la app los 10 primeros; solo cuentan actividades del deporte del club; clubes de más de 50.000 miembros no tienen feed de actividad reciente: https://support.strava.com/en-us/articles/15402172-clubs-on-strava [P]. Para figurar en el ranking del club la actividad no puede estar en "Only You" ni "Followers": https://support.strava.com/en-us/articles/15401755-how-do-i-resolve-an-activity-flag-on-strava [P].
- Conducta que busca: identidad de pertenencia, comparación semanal entre pares con ventana corta (ver abajo), organización de salidas.
- Quién queda afuera / respuesta del producto: el ranking semanal con reinicio fuerte da a todos una nueva oportunidad cada lunes y evita rankings acumulados; la app solo muestra el top 10 y tu puesto debajo; hay "podio" de la semana pasada con 3 categorías. No encontré segmentación del ranking de club por edad ni por nivel. Las reseñas: "Club features totally sucks, no leaderboards, stats" (Play 2026-10-19, 2 estrellas); "leader board for club member performances is also very erratic as it misses a number of activities to update" (Play 2026-07-21, 1 estrella); "Activity does not show in Club Activity Feed even though Activity Visibility is set to Everyone" (Play 2026-11-09) [R].
- Privacidad/opt-out: la lista de miembros de clubes grandes solo muestra a quienes seguís; los ajustes del feed del club se eligen al unirse al primer club y valen para todos. Los menores de 18 no tienen "Club Messages": https://support.strava.com/en-us/articles/15401541-club-messaging [P].
- Costo de operarlo: lo asume el administrador del club (aprobar solicitudes, publicar, crear eventos, exigir waivers): https://support.strava.com/en-us/articles/15402172-clubs-on-strava y https://support.strava.com/en-us/articles/15401655-how-do-i-create-and-manage-club-posts-on-strava [P]. El administrador puede dejar solo a admins publicar. Hay estafas y bots que infiltran clubes: "bots are creating profiles, joining a bunch of run clubs and then posting scams... 3 different, well established run clubs in the Boston area" (Play 2026-09-15, 2 estrellas) [R].
- Evidencia: Strava informa "nuevos clubes casi cuadruplicados en 2025 hasta 1 millón en total", clubes de senderismo x5,8, de running x3,5, eventos organizados por clubes x1,5 (nota de la empresa 2025-12-02, vía https://www.runninginsight.com/movement-is-in-running-is-cool-and-community-rules [S]). En 2021: 750.000 clubes y "club audience growth +279%" en 2018-2021 según material para marcas, con muestra de 100 clubes de marcas y sin método (https://business.strava.com/resources/strava-clubs-vs-traditional-social-media [M]).
- Gratis o pago: crear y unirse a clubes es gratis; crear una ruta nueva para el evento requiere suscripción (https://support.strava.com/en-us/articles/15401898-how-do-i-create-and-manage-group-events-for-my-club [P]).

### Ficha S5. Eventos de club y quién confirma asistencia

- Regla exacta: admins y dueños crean el evento (hora, fecha y lugar obligatorios; no pueden durar más de un día; tipo Social, Workout o Competition; hasta cuatro grupos de ritmo; tope de cupo opcional "RSVP Cap" que deshabilita "Join" al llenarse; opción "Discoverable"): https://support.strava.com/en-us/articles/15401898-how-do-i-create-and-manage-group-events-for-my-club [P]. Los miembros confirman con "I'm in" / "Join Event". Los admins pueden exigir waivers (hasta 5); los menores de 18 no pueden confirmar en clubes con waivers: https://support.strava.com/en-us/articles/15401553-club-waivers-for-club-admins [P].
- QUIÉN CONFIRMA LA ASISTENCIA REAL: no lo hace el admin ni un QR: lo infiere GPS. "Club Event Insights" cuenta como asistentes a quienes subieron una actividad que empieza dentro de ±30 minutos del inicio, en el punto de encuentro o inicio de ruta, y también a quien corrió en grupo con alguien que confirmó; solo para eventos de carrera, los últimos 5; el admin recibe una notificación 12 horas después; datos previos al 9 de julio de 2025 pueden ser inexactos: https://support.strava.com/en-us/articles/15401581-club-event-insights [P (leída vía extracto de buscador, no HTML completo)].
- Conducta que busca: salir juntos, volver a la sede/club ("event browse" en la pestaña Groups desde abril 2026: https://endurance.biz/2026/industry-news/strava-rolls-out-annual-best-efforts-and-expands-global-language-support/ [S]).
- Quién queda afuera: quien no graba con Strava no cuenta como asistente; menores en clubes con waiver; quien no puede seguir el ritmo se resuelve con grupos de ritmo.
- Quejas: "The map feature is so hopelessly broken that it is impossible for clubs to create running events" (iOS US 2026-10-23, 1 estrella) [R].
- Evidencia: nota de la empresa: "eventos organizados por clubes x1,5 interanual" (ver S4).

### Ficha S6. Desafíos (challenges)

- Regla exacta (públicos): desafíos de un día a un mes con metas de distancia, elevación, tiempo, coincidencia con un segmento o días activos; se compite en ranking o se sigue en privado; para el ranking las actividades deben estar en "Everyone" y NO cuentan actividades manuales; para el progreso individual sí cuentan Followers, Only You, manuales (si son elegibles) y actividades marcadas; si subís varias el mismo día se usa la que más aporta; hay "Trophy Case" con insignias de completado; algunos desafíos tienen premios de marcas, "elegibilidad y entrega a total discreción del socio": https://support.strava.com/en-us/articles/15401916-strava-challenges [P].
- Regla exacta (grupales, solo móvil): privados y visibles solo para participantes; el creador puede invitar hasta 199 atletas que lo siguen; participantes deben ser suscriptores o tener prueba; tipos: Most Activity (ranking por tiempo, distancia o desnivel), Fastest Effort (ritmo promedio en una distancia), Longest Single Activity, Group Goal (meta colectiva SIN ranking): https://support.strava.com/en-us/articles/15401736-how-do-group-challenges-work-on-strava [P] (artículo fechado 2026-09-30). Los "Best Effort challenges" son contra uno mismo y sin ranking: https://support.strava.com/en-us/articles/15401616-how-do-best-effort-challenges-work-on-strava [P].
- Conducta que busca: meta con fecha de cierre, insignia al completar, presión social pequeña del grupo privado. La opción "Group Goal" sin ranking es la respuesta a "el ranking solo sirve al de arriba".
- Quién queda afuera: usuarios gratis en grupales; quien graba manual; quien tiene actividades privadas (no entra al ranking público). Reseñas: "taking away the participation in custom group challenges for nonsubscribers took away a lot of the appeal... I really liked having group challenges with my family but now they can't participate without subscribing" (Play 2026-07-08, 3 estrellas); "challenges I never signed up for under my active tab" (Play 2026-07-16, 1 estrella) [R].
- Costo: las marcas pagan para patrocinar desafíos; caso propio de Strava: 490 atletas, 90 equipos, 7.700 días activos en un desafío de marzo con meta de 20 días activos y entradas al maratón de Nueva York como premio, sin tasa de finalización publicada: https://business.strava.com/resources/sponsored-challenges-with-group-fitness [M].
- Cuándo pasó a pago: desafíos grupales solo para suscriptores desde agosto de 2024; antes cada atleta tenía 3 desafíos gratis (extracto de la comunidad de Strava, login requerido, NO leído completo): https://communityhub.strava.com/general-chat-2/changes-to-strava-group-challenges-3678 y la ayuda actual confirma la regla vigente. Reacción citada en el extracto: "no way everyone is going to subscribe (even a free trial) to join for a group of about 20".

### Ficha S7. Rachas (streaks)

- Regla exacta: racha SEMANAL (lunes a domingo): una actividad de al menos 60 segundos por semana mantiene la racha; todos los tipos de actividad, manuales incluidas y cualquier privacidad cuentan; se puede subir tarde y restaurar; borrar la única actividad de la semana la rompe; se ve en Progreso: https://support.strava.com/en-us/articles/15401580-streaks-on-strava [P (extracto de buscador, no HTML completo)]. Hay "Weekly Streak Stickers" para compartir (blog de Strava) [P].
- Conducta que busca: no cortar la cadena semana a semana, con umbral muy bajo (60 segundos). Es un diseño que no castiga el descanso.
- Quién queda afuera: casi nadie por diseño. Quejas específicas: NO ENCONTRADAS.
- Evidencia: sin cifras de la empresa.

### Ficha S8. "Month in Sport" y Year in Sport (resumen)

- Regla exacta de Month in Sport: se genera con al menos 3 actividades del mes anterior, solo móvil, se actualiza el día 26; incluye días activos, "Trophy Case" (hasta 4 logros, solo suscriptores), "Social Competition" (solo suscriptores: empareja con 1 o 2 seguidores mutuos con métricas dentro de 30% de las tuyas, mismo deporte principal del mes, algún nivel de interacción como kudos o mismo club; no incluye bloqueados, silenciados o spam; marcar favorito sube la probabilidad; silenciar la anula; no usa actividades privadas); los gratis ven días, distancia, elevación y un gráfico de 12 meses: https://support.strava.com/en-us/articles/15401741-month-in-sport [P].
- Year in Sport personal: requiere suscripción y al menos 3 actividades; ventana del 8 de diciembre de 2025 al 23 de enero de 2026; solo móvil: https://support.strava.com/en-us/articles/15402051-why-is-my-year-in-sport-unavailable (y artículo en chino, https://support.strava.com/hc/en-us/articles/22067973274509-Your-Year-in-Sport) [P]. Strava dice que "se desbloquea vía suscripción" (road.cc [S con cita de la empresa]).
- Conducta que busca: reconocimiento y compartir tarjetas en redes. "Social Competition" busca rivalidad entre iguales.
- Quién queda afuera: gratis. Reseña: "hide their best feature, year end in sport, behind..." (iOS US 2025-12-11, 1 estrella). Prensa: "How pathetic does an app need to be to put their 'Year In Review' behind a paywall" (usuario de Facebook, road.cc) y defensores: "Everything can't be free, then people can't get paid" (usuario de Reddit citado por road.cc) [S].
- Evidencia: el informe agregado "Year in Sport" (12ª edición, 2025-12-02, encuesta a más de 30.000 personas y miles de millones de actividades) es marketing y datos de tendencias, no prueba de efecto: https://www.endurancesportswire.com/strava-releases-12th-annual-year-in-sport-trend-report-revealing-that-doomscrolling-is-out-movement-is-in/ [M].

### Ficha S9. Feed y descubrimiento (seguir, sugerencias, "On This Day")

- Regla exacta: el feed muestra actividades de a quienes seguís y publicaciones de clubes (https://support.strava.com/en-us/articles/15401655-how-do-i-create-and-manage-club-posts-on-strava [P]); los perfiles de menores exigen que cada seguidor nuevo pida aprobación (https://support.strava.com/en-us/articles/15401723-your-privacy-control-defaults-when-you-re-under-18-on-strava [P]). Las publicaciones de club se pueden silenciar club por club. Quejas: "less paywalls... " y ruido: "On This Day... Please add a toggle to remove this from my feed" (iOS US 2026-10-14, 3 estrellas); "my feed has been inundated with..." (iOS US 2021-07-23) [R].
- Evidencia de diseño: la propia Strava tiene un estudio de UX sobre uso del feed ("Understanding How Athletes Use the Feed", Amy Chong, 2017) pero Medium devolvió 403 y no pude leerlo: NO VERIFICADO.

### Ficha S10. Mensajería, menciones y grupos de chat

- Regla exacta: mensajes directos con tres ajustes (Following, Mutuals, No One), chats grupales con creador que nombra y administra, solo en la app móvil; "Club Messages" en canales abiertos a todos los miembros (sin canales privados) para clubes con 2 o más miembros; menores de 18 sin mensajería: https://support.strava.com/hc/en-us/articles/19255163090573-Messaging-on-Strava y https://support.strava.com/en-us/articles/15401541-club-messaging [P (extractos de buscador)]. Defecto de privacidad al crear cuenta: "Who can message you: Following" (https://support.strava.com/en-us/articles/15401763-your-privacy-defaults-when-you-create-a-strava-account [P]).
- Fecha de lanzamiento de mensajería: NO VERIFICADO.
- Quejas: spam y estafas: "I get follow requests on a nearly daily basis from what are clearly spam/fake/bot accounts... I'm getting quite tired of doing Strava's trust and safety work" (iOS US 2026-08-25, 2 estrellas); "Not very safe... had 40 friend request from random people" (iOS US 2026-11-07, 1 estrella) [R].

### Ficha S11. Moderación, trampas, seguridad

- Reportar contenido (actividades, fotos, perfiles) y bloquear: mensajes marcados van a un equipo de Trust & Safety: https://support.strava.com/hc/en-us/articles/6738598338061-Reporting-Content-on-Strava-for-Violations-of-Our-Community-Standards [P (extracto)].
- Quejas de moderación: "My account was suspended for one week after I reacted to a series of targeted, racist comments and flag spam left on my profile... Strava management penalized the victim of the harassment" (Play 2026-09-25, 1 estrella); "Honest users who care and try to clean up leaderboards are... blocked and ignored" (Play 2026-11-18) [R]. Soporte: varias reseñas dicen que solo hay un chatbot de IA ("Support is just an AI chatbot", iOS US 2026-08-21) [R].
- Mi lectura: el costo de moderación de Strava es alto y mayormente automatizado más "crowdsourced" (flags de otros atletas); no hay evidencia de que sea barato.

### Ficha S12. Perfil público, privacidad y el mapa de calor

- Regla exacta de los DEFECTOS al crear cuenta (mayores de 18): Perfil Everyone, Actividades Everyone, Actividades en grupo Everyone, Flyby No One, Diario de entrenamiento Private, Menciones Everyone, Mensajes Following, ocultar los primeros y últimos 200 metros del mapa, "Product Improvements" activado (alimenta Global Heatmap y Strava Metro), fotos públicas en rutas activadas, compartir con seguidores y "Personal Information Sharing" activados. Siempre visibles para todos los miembros: nombre y apellido, insignia, bio, cantidad de seguidores y seguidos. Con perfil "Everyone" hay una versión sin login que los buscadores pueden indexar: https://support.strava.com/en-us/articles/15401763-your-privacy-defaults-when-you-create-a-strava-account [P].
- Menores de 18 (cuentas creadas desde el 3 de septiembre de 2021): todo en "Followers", se oculta inicio y final del mapa en 400 m, "Product Improvements" no contribuye, Local Legends "No One", Flyby "No One", mensajes y Instant Workouts deshabilitados, y no aparecen en rankings ni desafíos: https://support.strava.com/en-us/articles/15401723-your-privacy-control-defaults-when-you-re-under-18-on-strava [P].
- Salir del mapa de calor: se desmarca "contribuir a funciones hechas por la comunidad" en Controles de privacidad; los cuatro mapas: Global (gratis), Weekly, Night y Personal (suscriptores): https://support.strava.com/en-us/articles/16046277-a-guide-to-strava-heatmaps [P] y https://support.strava.com/en-us/articles/15401630-weekly-heatmap [P]. Actividades "Followers" también contribuyen a Strava Metro por defecto (según extracto de https://support.strava.com/hc/en-us/articles/216919377-Activity-Privacy-Controls; inconsistencia interna sobre Global Heatmap: NO VERIFICADO).
- Flyby (ver a quién cruzaste) es opt-in (por defecto "No One"), solo web, y el sitio Labs se cierra el 2026-11-16 pero Flyby sigue en strava.com/flyby: https://support.strava.com/en-us/articles/18248734-strava-labs-is-retiring-find-flybys-at-strava-com-flyby [P].
- Polémicas: (1) Enero 2018: el mapa de calor, publicado en noviembre de 2017 con "27.000 millones de km de datos", mostró bases militares; Strava dijo que era "agregado y anónimo", que excluía actividades privadas y zonas de privacidad, y aconsejó revisar ajustes; usuarios con "privacidad reforzada" igual aparecían, según TechCrunch: https://techcrunch.com/2018/01/29/us-military-reviewing-tech-use-after-strava-privacy-snafu [S]; la carta del CEO de entonces y el detalle de zonas de privacidad "no activadas por defecto" son de prensa secundaria (BetaNews, Engadget, vía búsqueda) [S]. (2) Octubre 2024: Le Monde ("StravaLeaks") ubicó a jefes de Estado a través de perfiles públicos de sus guardaespaldas; Strava no tuvo respuesta ni cambio de defectos verificados en las fuentes que encontré: https://abcnews.go.com/US/wireStory/fitness-app-strava-gives-away-location-of-biden-trump-and-other-leaders-french-115229303 [S]. (3) Reseñas actuales: "the location of my runs can be seen even though my profile is private & the map visibility is hidden but it still tells shows the city & state for my runs to my followers" (iOS US 2026-10-03, 1 estrella); "The automatic 'Group Activity' matching feature on this app is reckless and intrusive... Strava automatically tags your profile as running 'with' them" (Play 2026-11-08, 3 estrellas) [R]. Regla del agrupamiento: coincide si otra actividad está "cerca" más de la mitad de tu tiempo, el ajuste es de toda la cuenta y es Everyone/Followers/No One: https://support.strava.com/en-us/articles/15401890-group-activities [P (extracto)].

## B.3 Cronología de Strava: lo que agregó, quitó, cambió o puso detrás de pago

| Fecha | Qué pasó | Reacción | Fuente |
|---|---|---|---|
| 2017-11 / 2018-01 | Mapa de calor global; revelación de bases militares | Crisis de privacidad; el ejército de EE.UU. revisó el uso de apps | TechCrunch 2018-01-29 [S] |
| 2020-05-18 | RETROCESO: rankings de segmentos completos, filtros (amigos, clubes, año, edad, peso), análisis, comparaciones y el constructor de rutas web pasan a suscripción; gratis queda el top 10 general y de mujeres; se elimina la marca "Summit"; el endpoint de leaderboard de la API se elimina sin aviso y la API de segmentos queda para suscriptores | DC Rainmaker: "pulling the rug out from both free and paid users alike"; 753 comentarios, la mayoría negativos; Strava: "not yet a profitable company", "especially complex and expensive to maintain", "more of our new feature development will be for subscribers" | https://developers.strava.com/docs/segment-changes/ [P]; https://www.dcrainmaker.com/2020/05/strava-leaderboard-reduces.html [S]; https://gizmodo.com/stravas-best-features-will-now-be-subscription-only-1843540292 [S] |
| 2020-06-10 | Lanzamiento de Local Legends por regiones (EE.UU. primero) | Mezcla: "cool, not earth-changing"; "encourage compulsive rather than skillful" | DC Rainmaker 2020-06-10 [S] |
| 2021-06 | Group Challenges (3 gratis, luego suscripción) | Cobertura positiva inicial | https://connectthewatts.com/2021/06/02/strava-releases-group-fitness-challenges-and-personalized-segment-recommendations/ [S, no leído en detalle] |
| 2021-09-03 | Defectos de privacidad especiales para menores de 18 | n/d | ayuda oficial (ver S12) [P] |
| 2021-10 | Local Legends para segmentos de Zwift seleccionados | n/d | ayuda oficial [P] |
| 2023-01-24 | Precio único por país (RU £6,99 a £8,99 mensual; EE.UU. US$11,99) y disculpa pública: "we just moved too fast" | "consternation"; mail automático de Apple calificado "unacceptable" | https://cyclingweekly.com/news/strava-apologises-for-confusing-subscription-pricing-hike [S con cita de la empresa] |
| 2024-08 | RETROCESO: crear o unirse a desafíos grupales solo para suscriptores o prueba (antes 3 gratis) | "took away a lot of the appeal" (reseñas 2026), publicaciones de la comunidad críticas | extracto comunidad (login) [S]; ayuda vigente [P] |
| 2024-10-28 | StravaLeaks (Le Monde): guardaespaldas | Prensa global; sin cambio verificado | ABC/AP [S] |
| 2024-11-11 | Nuevo acuerdo de API: apps de terceros no pueden mostrar tus datos a otros | Protestas ("kill off apps"), Strava aclaró que afecta a "menos de 0,1%" | https://the5krunner.com/2024/11/20/strava-issues-clarification/ y DC Rainmaker 2024-11 [S] |
| 2025-07-09 | Club Event Insights (asistencia por GPS) | n/d | ayuda oficial (ver S5) [P] |
| 2025 (todo el año) | "Relanzamiento de la suscripción", adquisiciones de Runna y The Breakaway | Sin reacción puntual verificada (la prensa de 2023 sí usó "Strava inflation" por el alza de precios) | nota de la empresa 2026-01-09 [S/M] |
| 2025-12 | RETROCESO: el recap personal "Year in Sport" pasa a ser de suscriptor (era gratis desde 2016 según Ars Technica) | Fuertes quejas en Reddit y prensa | road.cc 2025-12-23 [S]; Ars Technica (vía búsqueda) [S] |
| 2026-01-08 | Instant Workouts a todos los suscriptores | n/d | nota de empresa (vía búsqueda) [S] |
| 2026-04-21 | Annual Best Efforts (multi-año para suscriptores), Event Browse en la pestaña Groups, 24 idiomas | n/d | https://endurance.biz/2026/industry-news/strava-rolls-out-annual-best-efforts-and-expands-global-language-support/ [S] |
| 2026-10/11 | Reseñas con quejas de que "mejores tiempos" y "PRs" están detrás de pago, ventanas emergentes de suscripción en cada apertura, "sticker" de compartir ahora pago | Alta | iOS US 2026-11-20 y Play 2026-11-24 [R] |
| 2026-11-16 | Cierre del sitio Strava Labs (Flyby sigue) | n/d | ayuda oficial [P] |

Lectura de los retrocesos: cada vez que Strava quita algo, lo hace llevando un diferenciador social-competitivo (rankings, desafíos de grupo, recaps) a la suscripción, y deja gratis el núcleo de actividad, seguidores, kudos, comentarios, clubes y eventos. Las reseñas demuestran que lo que más duele es lo que tenían gratis y lo que usaban para jugar con sus amigos (desafíos grupales y rankings), no lo analítico.

## B.4 Primer mes de un usuario nuevo en Strava

Verificado (a partir de defectos y reglas):
- Perfil y actividades públicos por defecto (mayores de 18) y mapa con 200 m ocultos al inicio y final: https://support.strava.com/en-us/articles/15401763-your-privacy-defaults-when-you-create-a-strava-account [P].
- Primera semana: una actividad de 60 segundos arranca la racha semanal: https://support.strava.com/en-us/articles/15401580-streaks-on-strava [P].
- Tras 3 actividades en el mes se genera "Month in Sport" (día 26 de cada mes); con "Social Competition" y "Trophy Case" solo para suscriptores: https://support.strava.com/en-us/articles/15401741-month-in-sport [P].
- Desafíos mensuales con insignia de completado: ficha de App Store [M] y https://support.strava.com/en-us/articles/15401916-strava-challenges [P].
- Reseñas indican "pop-ups" de suscripción en cada apertura (iOS US 2026-11-20, Play 2026-11-22, 2026-11-24) y que los gratis ven un gráfico limitado [R].
- Pantallas de registro: lo que se pide (nombre, apellido, fecha de nacimiento, género, ubicación) viene de un análisis de terceros que no pude confirmar secuencia ni momento (https://screensdesign.com/articles/strava-onboarding-design/): NO VERIFICADO como secuencia completa. Experimentos de crecimiento y onboarding publicados por el equipo de diseño de Strava en Medium: bloqueado (403), NO VERIFICADO.

## B.5 Evidencia de que funciona (Strava), separando dato de marketing

| Afirmación | Origen | Tipo | Nota |
|---|---|---|---|
| 14 mil millones de kudos en 2025, +20% | Nota de la empresa 2025-12-02 | M (volumen) | No mide efecto |
| 1 millón de clubes, nuevos clubes x4 en 2025 | ídem | M | |
| "Corridas subidas por grupos de 10+ personas subieron 18%" | https://business.strava.com/resources/sponsored-challenges-with-group-fitness | M | Sin método |
| Clubes con desafíos: más miembros, interacción y crecimiento semanal; marcas que patrocinaron desafíos crecieron su club 1,5x más | https://business.strava.com/resources/strava-clubs-vs-traditional-social-media | M | Muestra de 100 clubes de marcas, un trimestre, sin control |
| Quienes recibían más kudos corrían más (329 personas, 5 clubes holandeses) | Radboud, nota en https://runningmagazine.ca/?p=91520 | S (estudio) | Correlacional, no leí el paper |
| 59% prefiere conocer gente en un grupo de fitness que en un bar; 55% de Gen Z cita las conexiones sociales entre sus razones para sumarse a un grupo | https://business.strava.com/resources/sponsored-challenges-with-group-fitness (cita del Year in Sport de la empresa) | M (encuesta) | |
| Retención de quien usa clubes/desafíos frente a quien no | NO ENCONTRADA | | |

## B.6 Gratis o pago (Strava), resumen por mecánica

| Mecánica | Hoy | Fuente |
|---|---|---|
| Seguir, feed, kudos, comentarios, mensajes, clubes, eventos de club, publicaciones de club, Flyby (web), Beacon en la app | Gratis | declaración de la empresa (road.cc) y ayuda; Beacon: https://support.strava.com/en-us/articles/15402044-what-features-are-included-in-a-strava-subscription [P] |
| Ranking de segmentos: top 10 | Gratis | developers.strava.com [P] |
| Ranking completo y filtros (edad, peso, seguidores, club, período) y Live Segments | Suscriptor | https://support.strava.com/en-us/articles/15402044-what-features-are-included-in-a-strava-subscription [P] |
| Local Legends: corona y top 10 | Gratis; comparaciones y gráficas: suscriptor | https://support.strava.com/en-us/articles/15401751-local-legends [P] |
| Desafíos grupales | Suscriptor o prueba | https://support.strava.com/en-us/articles/15401736-how-do-group-challenges-work-on-strava [P] |
| Desafíos públicos (galería) | NO VERIFICADO si unirse exige suscripción; la ayuda no lo dice | https://support.strava.com/en-us/articles/15401916-strava-challenges [P] |
| Month in Sport | Parcial (tarjetas sociales y trofeos: suscriptor) | https://support.strava.com/en-us/articles/15401741-month-in-sport [P] |
| Year in Sport personal | Suscriptor (desde 2025-12) | road.cc [S] |
| Mapas de calor: Global gratis; Weekly, Night y Personal: suscriptor | | https://support.strava.com/en-us/articles/16046277-a-guide-to-strava-heatmaps [P] |

---

# PARTE C. Síntesis de evidencia

## C.1 Tabla mecánica × producto, con fuerza de la evidencia

Escala: Alta = fuente primaria con regla exacta y/o muchos datos coincidentes; Media = existencia confirmada en primaria pero reglas incompletas, o buena prensa/reseñas; Baja = solo una reseña, una frase o inferencia; "Ausente" = busqué y no hay.

| Mecánica | BIGG | Evidencia BIGG | Strava | Evidencia Strava |
|---|---|---|---|---|
| Reserva de clase con cupo y cancelación | Sí (núcleo) | Alta | n/a | n/a |
| Ranking / leaderboard | Ausente | Media (ausencia) | Sí (segmentos, clubes, desafíos) | Alta |
| Segmentación del ranking (edad, peso, seguidores, club, período) | Ausente | Media | Sí (de pago, salvo top 10 y mujeres) | Alta |
| Ranking por constancia (no velocidad) | Ausente | Media | Local Legends (90 días) | Alta |
| Puntos | Ausente | Media | Ausente (hay "Relative Effort", que es analítica de esfuerzo, no puntos de comunidad) | Media |
| Insignias / trofeos | Ausente | Media | Sí (desafíos, Trophy Case) | Alta |
| Rachas | Ausente | Media | Sí (semanales) | Alta (regla), baja (efecto) |
| Desafíos individuales | Ausente | Media | Sí | Alta |
| Desafíos de grupo | Ausente | Media | Sí (solo suscriptores) | Alta |
| Clubes / grupos | Ausente (la "comunidad" es la sede y su gente) | Media | Sí | Alta |
| Eventos y confirmación de asistencia | "Eventos exclusivos" (reglas NO VERIFICADAS) | Baja | Sí (RSVP; asistencia real por GPS) | Alta |
| Feed de actividad | Ausente | Media | Sí | Alta |
| Kudos / reacciones / comentarios | Ausente | Media | Sí | Alta |
| Amigos / seguidores | "BIGG Friends" (compartir bloques; sin "desamigar") | Baja a media | Sí (seguidores) | Alta |
| Perfil público y qué muestra | Nombre visible a quien comparte clase | Alta (cláusula), baja (detalle) | Sí, público por defecto | Alta |
| Mensajería | Coach ↔ socio en la app (rota a veces) | Media | Sí (directos, grupos, clubes) | Media |
| Resumen anual | Ausente | Media | Sí (de pago desde 2025-12) | Alta |
| Invitar amigos / referidos | Programa de referidos (reglas NO VERIFICADAS) | Baja | Invitar a clubes por seguimiento mutuo | Media |
| Recompensas canjeables / descuentos | Ausente (premio a la fidelidad = paquete anual) | Baja | Descuentos de marcas en "Perks" (suscriptores) y premios de desafíos patrocinados | Media |
| Qué ve el coach / entrenador | Coach asignado; vista exacta NO VERIFICADA | Baja | Admin de club ve "Event Insights" | Media |
| Pantallas en el salón / sensores / competencias entre sedes | NO ENCONTRADO | Baja (ausencia por búsqueda dirigida) | n/a | n/a |
| Onboarding de los primeros días | Clase de prueba gratis + coach; la app se explica en recepción | Media | Defectos públicos, racha, Month in Sport; secuencia de pantallas NO VERIFICADA | Baja |

## C.2 Lo que busqué y NO encontré

BIGG:
- Reglas del programa de referidos (premio, tope, quién valida).
- Contenido y reglas de "Eventos exclusivos" y de "Biggverse".
- Funcionamiento exacto de "BIGG Friends": cómo se invita, qué ve el amigo, privacidad.
- Quién desarrolla la app (equipo propio o proveedor) y panel que ve el coach.
- Cualquier ranking, puntos, insignias, desafíos, rachas, pantallas de salón, sensores o competencias entre sedes.
- Términos y condiciones argentinos de gimnasio y de privacidad (solo vi los de la entidad española y los de la app).
- Datos de retención, asistencia o crecimiento atribuidos a la app o a la comunidad.
- Reseñas en foros (Reddit y comunidades de crossfit/funcional argentinas): sin acceso a Reddit; la búsqueda web no devolvió hilos.
- Epígrafes de Instagram y TikTok de BIGG (solo bio y títulos de historias).
- Número actual de socios y de usuarios de la app.

Strava:
- Fecha de lanzamiento de la mensajería y de las publicaciones de club.
- Texto completo del anuncio oficial de 2020 en el blog de Strava (usé documentación de desarrolladores, DC Rainmaker y Gizmodo).
- Hilo oficial de agosto de 2024 sobre desafíos grupales (exige login; solo extractos).
- Estudio de UX "Understanding How Athletes Use the Feed" y posts de diseño de crecimiento (Medium devolvió 403).
- Reacción de Strava a StravaLeaks y cualquier cambio de defectos posterior.
- Si unirse a desafíos públicos de la galería exige suscripción.
- Retención, ARPU o efecto causal de clubes/desafíos con datos de la empresa (el S-1 no es público).
- Quejas sobre la mecánica de rachas.
- Secuencia real de onboarding.

## C.3 Las 5 afirmaciones de este informe de las que estoy menos seguro

1. "BIGG no tiene ranking, puntos, insignias, desafíos ni clubes en la app." Es una afirmación de ausencia. La app es solo para socios y no pude abrirla. La base es: ninguna mención en ficha, web, FAQ, 25 notas de versión, términos y 286 reseñas. Pero la sección "Biggverse" (2023), "BIGG Friends", "Eventos exclusivos" y "Nuevo Home" (con hábitos y wearables) son cosas cuyo contenido no pude ver, y alguna podría contener un elemento de ranking o desafío.
2. "BIGG Friends permite compartir bloques con amigos y no permite desamigar." Lo primero viene de la nota de versión (primaria, pero escueta). Lo segundo viene de UNA reseña de 2026-09-20 de un usuario con una cuenta de EE.UU.
3. "Google Play de BIGG tiene 3,1 estrellas y el sitio dice 4,9 en ambas tiendas." La cifra 3,06 con 431 ratings sale de la ficha en español de Argentina. El orden del histograma 162/33/29/16/184 como 1 a 5 estrellas es inferido (coherente con mi muestra de reseñas). La discrepancia con el sitio es sólida; el histograma, no.
4. "Desafíos grupales de Strava pasaron a suscriptores en agosto de 2024." La regla vigente la confirma la ayuda (artículo de 2026-09-30), pero la fecha y la existencia de "3 gratis" salen de extractos de buscador de la comunidad de Strava, que exige login y no pude abrir. Idem el carácter del Year in Sport "gratis desde 2016" (Ars Technica vía búsqueda; road.cc no lo confirma).
5. "La asistencia a eventos de club se confirma por GPS (±30 minutos, punto de encuentro) y solo para eventos de carrera." Leí el artículo vía extracto de buscador, no el HTML completo; el recorte "solo carrera" y "últimos 5 eventos" podría haber cambiado. También menos seguro: el estudio de Radboud y el de Minnesota los conozco solo por notas periodísticas.

Observación general sobre fuentes de BIGG: las notas de prensa sobre BIGG (Indomito, NoticiasD, HighXtar, Infonegocios) son promocionales o de sponsor; las cifras (11 mil socios, 20 mil usuarios, 4,9 estrellas, "premiada internacionalmente") no se corroboraron de forma independiente. "Premiada internacionalmente" no tiene premio nombrado en ninguna fuente: NO VERIFICADO.
