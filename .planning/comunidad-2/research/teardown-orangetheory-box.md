# Teardown de comunidad: Orangetheory vs. apps de box (SugarWOD, Wodify)

Fecha de la investigación: 2026-11-26. Idioma: español. Reglas: cada afirmación lleva su URL; lo que no pude confirmar en fuente primaria dice NO VERIFICADO.

## 0. Método, fuentes y límites (leer primero)

Material crudo bajado en `/tmp/claude-1000/-home-franco-projects-el-templo/53b85a75-66cd-4fe4-8e76-7dac3165927c/scratchpad/raw2/`:

- `lookup_*.json`: API pública iTunes (descripción y notas de versión vigentes de las 3 apps).
- `rev_<appId>_<página>.json`: feed RSS de reseñas del App Store, 10 páginas x 50 por app (`https://itunes.apple.com/us/rss/customerreviews/page=N/id=ID/sortby=mostrecent/json`). Ojo: el feed devuelve como máximo 500 reseñas, así que la ventana es distinta por app: OTF 2024-10-09 a 2026-11, SugarWOD 2020-01 a 2026-11, Wodify 2021-05 a 2026-10. Son reseñas de iPhone en EE.UU.; la posición dentro de la página se corre cuando entran reseñas nuevas, por eso cito siempre fecha + versión + página.
- `otf_promo.txt`, `otf_promo_feb26.txt`: Promotion Terms oficiales de OTF (la de febrero 2026 es copia de Wayback). `otf_*app_faq*.txt`: FAQ oficial de la app. `jot_*.txt`: Rules & Policies y contratos de membresía de franquicias.
- `wy_art_<id>.txt`: artículos del centro de ayuda de Wodify. help.wodify.com bloquea navegadores con Cloudflare (403) pero deja pasar `curl` plano contra el endpoint JSON público de Zendesk (`/api/v2/help_center/en-us/articles/<id>.json`); lo que cito como "help.wodify.com/hc/..." es el `html_url` de ese mismo artículo.
- `swh_*.txt`: artículos del centro de ayuda de SugarWOD. help.sugarwod.com hoy falla el handshake TLS, así que leí copias de Wayback Machine de 2023 y 2025: el texto puede estar desactualizado respecto de la app de hoy.
- `box_*.txt`: páginas de dos boxes reales (Triangle CrossFit, Fit2Live) con su programa de hitos.

Límites que afectan las conclusiones:

- Reddit: bloqueado. WebFetch dijo "unable to fetch from www.reddit.com"; `www.reddit.com/.../search.json` devolvió 403; old.reddit.com devolvió una pantalla "Welcome to Reddit" de 342 KB sin resultados; el RSS de búsqueda dio 404; PullPush respondió 429 diciendo que no ofrece scraping a agentes (no insistí); los espejos Redlib probados estaban caídos o con desafío anti-bot. Resultado: NO tengo hilos de foros abiertos por mí. Dos datos de Reddit que aparecen abajo vienen del resumen de un buscador y están marcados como segunda mano.
- Fichas de Google Play: solo SugarWOD abrió (500.000+ descargas, `https://play.google.com/store/apps/details?id=com.flatironssoftware.sugarwod`); para OTF y Wodify no encontré el id de paquete (404). Historial de versiones del App Store: la API y el HTML solo traen la versión vigente, no el historial; la cronología sale de ayuda oficial, "What's New" de Wodify y reseñas con versión.
- Cifras de "evidencia de que funciona": ninguno de los tres productos publica datos de retención verificables de forma independiente. Todo lo que hay es marketing o casos de estudio del proveedor, y lo separo en cada ficha.

Fichas de las apps (para contexto):

| App | Versión vigente | Nota/calificaciones (US) | Fuente |
|---|---|---|---|
| Orangetheory Fitness | 5.10.0 (2026-11-16) | 4,92 con 500.462 calificaciones | https://itunes.apple.com/lookup?id=1424351827&country=us |
| SugarWOD (Daxko) | 11.2.0 (2026-11-18) | 4,90 con 91.103 calificaciones | https://itunes.apple.com/lookup?id=665516348&country=us |
| Wodify (app del cliente) | 238.1 (2026-09-09) | 4,92 con 16.987 calificaciones | https://itunes.apple.com/lookup?id=1563729830&country=us |

Diferencia estructural que condiciona todo lo demás (verificada):

- Orangetheory: el gimnasio es de un franquiciado, la reserva/cobro/check-in corren sobre Mindbody ("MBO") y la app de socios se engancha a eso. El FAQ oficial dice que los estudios deben hacer el check-in de los socios o marcarlos "late canceled", y que si no, la app muestra "Canceled" donde debería decir "Attended": https://www.orangetheory.com/en-us/app-faq
- SugarWOD: NO hace operaciones de gimnasio (pagos, agenda, contabilidad). Texto oficial: "we don't do gym operations (payments, scheduling, accounting, etc)" y se integra con Zen Planner / PushPress: https://web.archive.org/web/2023/https://help.sugarwod.com/hc/en-us/articles/235804808-Does-SugarWOD-do-gym-operations- . Una reseña lo confirma desde el lado del usuario: "Need an entirely separate app to reserve classes" (2024-12-04, v7.8, feed de SugarWOD).
- Wodify: es todo-en-uno (reserva, sign-in, cobro, rendimiento). La capa de comunidad más rica depende del add-on "Perform" y del plan (ver 3.x).

---

## 1. Ranking entre compañeros

### 1.1 SugarWOD: pizarrón del día (scoreboard)

- Regla exacta: el pizarrón es por gimnasio + workout + día, no por clase horaria. El texto oficial dice que el Whiteboard "tells you what is happening at your Primary Gym ... each day" y que ahí se registran los scores y se participa socialmente: https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/203679357-What-is-the-Whiteboard- . No encontré ninguna función de separar por horario de clase (inferencia a partir de que la ayuda no la menciona; NO VERIFICADO como ausencia).
- Rx/escalado: para guardar el resultado hay que elegir "Rx" o "scaled": "You will need to select 'Rx' or 'scaled' before you can save": https://web.archive.org/web/2023/https://help.sugarwod.com/hc/en-us/articles/202260740-Log-my-workout-result-on-the-Whiteboard- . Cómo se ordena Rx contra escalado en el tablero: NO VERIFICADO (el artículo "What are the workout scoring options" no está archivado).
- Orden: cada atleta elige ver el tablero por score o por nombre (iOS: Ajustes > Scoreboard Sort; Android: filtro). En Android también puede elegir ver "My Friends Only" o "All Athletes at your Gym": https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/360022853274 . La página de producto lo vende así: "sorted by result or alphabetically depending on your thirst for competition": https://www.sugarwod.com/athlete-features/
- Pantalla en el salón (BoxTV): es una página web que el gimnasio proyecta; puede mostrar un marcador en tiempo real de quienes registraron ese día; el dueño elige orden alfabético, cronológico (hora en que se cargó) o por score, y cuántas filas mostrar (muchos usan 10): https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/360037968314-How-to-use-BoxTV-as-a-live-scoreboard . El propio texto dice "Sort the scores your athletes log in the way that supports your gym's culture".
- Conducta que busca: comparación social amistosa ("Enjoy some friendly competition with gym leaderboards ... Celebrate when you're at the top and know when you've got work to do"): https://www.sugarwod.com/athlete-features/
- Quién queda afuera:
  - Quien está en una categoría que la app no modela. Reseña 2020-07-14 (v6.6.3, 3 estrellas): "It would be great to have a way to track Rx+ workouts. Currently, you can only denote Rx or scaled." Reseña 2024-05-24 (v7.7, 3 estrellas, página 4): pide hace años un menú para "Masters" y "elites"; "have to scroll through and read every single comment to see who did RX plus and who did Masters RX all mixed up and only two categories". Feed: https://itunes.apple.com/us/rss/customerreviews/page=4/id=665516348/sortby=mostrecent/json
  - Los principiantes: no hay función específica. El propio sitio del producto muestra a un usuario que quedó último y lo tomó como incentivo: "I'm bottom of the men's list in my CF gym of those who record w SugarWOD, but it gives me the incentive to push a little hard" (testimonio en https://www.sugarwod.com/athlete-features/, texto elegido por el proveedor, no una reseña neutral).
- Privacidad y opt-out (el mejor control de los tres): cuatro niveles de "Workout Visibility": totalmente privado (nadie lo ve, ni amigos previos); solo amigos; amigos + miembros de tu gimnasio; todos. Con "solo amigos" tus iniciales aparecen en el pizarrón del gimnasio con tu score pero sin foto, y quienes no son tus amigos no pueden abrir tu resultado ni darte fist bumps ni comentar: https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/236233408-What-do-the-Workout-Visibility-levels-mean- . (En la copia de Wayback se perdieron las negritas con los nombres exactos de las opciones; no los cito.) Efecto colateral documentado: si el atleta no está en "gimnasio" o "todos", sus compañeros no pueden interactuar: https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/235879487-Why-can-t-people-see-my-photo-give-me-fistbumps-or-comment-
- Quejas y elogios textuales:
  - Elogio (testimonio del sitio del proveedor): "Seeing the rest of the gyms results is appreciated" y "it gives me the incentive to push a little hard": https://www.sugarwod.com/athlete-features/
  - Queja de fricción: "Can't view other non-friend user scores" (2024-11-25, v7.8, 1 estrella, feed 665516348). Es consistente con el modelo de privacidad por defecto, pero NO VERIFICADO que sea esa la causa.
- Costo para el staff: el pizarrón se alimenta solo del atleta; el staff solo programa el workout. Cero trabajo de moderación documentado, salvo que los comentarios sean del atleta (no hay moderación staff documentada en lo que leí; NO VERIFICADO).
- Evidencia de que funciona: solo marketing ("Your members will engage with your gym through the SugarWOD app 5 times per day", https://www.sugarwod.com/athlete-features/). Sin datos independientes.

### 1.2 Wodify: leaderboard del día

- Regla exacta: el resultado se registra contra el workout del día del programa; para poder loguear hay que estar "signed into a class, on the same day and in the same program as the workout": https://help.wodify.com/hc/en-us/articles/360060974874-Track-Your-Performance . Es decir, el ranking está atado a la asistencia confirmada (sign-in), a diferencia de SugarWOD. La clase/horario exacto como filtro del leaderboard: NO VERIFICADO (no encontré el artículo que lo describa).
- Rx/escalado: el cliente puede fijar "Default Scaling" Rx o Scaled al registrar (What's New 2026-06-26): https://help.wodify.com/hc/en-us/articles/41485257338903 ; desde 2026-05-02 los componentes no-levantamiento default a Rx: https://help.wodify.com/hc/en-us/articles/40127425231127 . Cómo se ordena Rx vs. escalado: NO VERIFICADO.
- Por género: opción "Gender Neutral Experience" (Non-Binary / Prefer Not to Specify) que muestra "en forma no generizada" Kiosk+ (paneles de Resultados y Leaderboard), el leaderboard de la app móvil y los perfiles: https://help.wodify.com/hc/en-us/articles/360017638753-Offer-a-Gender-Neutral-Experience . La búsqueda de web también devolvió el blog oficial sobre la misma función (no pude abrirlo, 403).
- Unidades: el leaderboard cambia a la unidad en que se cargó el resultado: https://help.wodify.com/hc/en-us/articles/41469461453335-Default-Client-Workout-Settings
- Pantalla en el salón (Kiosk+): "displaying your simple sign-in, workout, and leaderboard"; los paneles de sign-in y resultados "display member profile pictures and names"; visitantes (drop-ins, pruebas, ClassPass) llevan un símbolo junto al nombre: https://help.wodify.com/hc/en-us/articles/9639394363159-Set-Up-Kiosk . El leaderboard en TV requiere el add-on Perform (según el buscador, citando la ayuda de Kiosk+; el artículo "Understand Coachboard Functions in Kiosk+" dice "Required Add-On: Wodify Perform": https://help.wodify.com/hc/en-us/articles/12277777089175 ).
- Privacidad y opt-out: dos capas. (a) El gimnasio puede apagar el compartir resultados para todos. (b) Si el gimnasio lo deja público, "you can decide to hide your personal results ... Settings > Privacy, and toggle 'My Results in Wodify App' off": https://help.wodify.com/hc/en-us/articles/41469461453335-Default-Client-Workout-Settings . El artículo no dice si esto también te saca de la pantalla del salón (Kiosk+): NO VERIFICADO.
- Quién queda afuera / qué hicieron: dos respuestas del proveedor. (1) Comentarios y likes se pueden desactivar por cliente (el motivo que da la ayuda: "offensive language, bullying, if they are under 18"): https://help.wodify.com/hc/en-us/articles/208738608-Manage-Comments-and-Likes-on-Leaderboard . (2) Neutralidad de género. Para principiantes: nada específico encontrado.
- Quejas textuales (App Store, feed 1563729830):
  - "Leaderboard takes forever to load, if it even does" (2022-10-31, v147.1, 2 estrellas).
  - "Please bring back the old leaderboard so much better!" (2022-03-22, v135.7, 2 estrellas, página 6).
  - "I can't see the leaderboard now after the most recent update." (2021-11-19, v130.11, 1 estrella, página 6).
  - "They just put a new UI to Wodify Athlete and now you can't filter the leaderboard to include all gyms." (2021-10-21, v0.134.2, 1 estrella, página 7).
  - "in what world is a leaderboard more important than waitlist notifications?" (2022-02-16, v134.6, 2 estrellas).
  - "Leaderboard pics too small ... I do like the 'swipe to like' feature!" (2021-06-23, v0.88, 3 estrellas, página 7).
  - Elogio de motivación: "The leaderboard is what motivates me and yet I can't access it. I'd rather have the old app if the leaderboard isn't going to work" (2022-11-17, v147.1, 5 estrellas, página 4).
  - Feed: https://itunes.apple.com/us/rss/customerreviews/page=N/id=1563729830/sortby=mostrecent/json con N = 1 a 7 (las páginas pueden correrse; las reseñas citadas están entre las páginas 1 y 7 al momento de bajarlas).
- Costo para el staff: alto en sign-ins, porque el ranking solo funciona si el cliente está "signed in". Una reseña lo llama fricción y "dark pattern" (ver sección 6).
- Evidencia de que funciona: marketing del proveedor ("Spark friendly competition and connection with a real-time leaderboard where clients can compare scores, leave likes and cheer each other on", https://www.wodify.com/products/performance-tracking ) y una cita de dueño: "They can all kind of keep track of themselves and each other on the leaderboard" (https://www.wodify.com/use-cases/retain-clients ). Sin métricas independientes.

### 1.3 Orangetheory: pantallas del salón

- Qué muestran: pantallas grandes con las estadísticas y los "Splats" de todos los presentes durante la clase. Texto oficial de OTF: "the large TV screens that show everyone's stats and Splats throughout class": https://www.orangetheory.com/en-us/articles/10-things-we-bet-you-didn-t-know-about-orangetheory-fitness
- Regla de los Splat Points: "minutes spent in the orange and red zones. Aim for 12 or more Splat Points per class": https://www.orangetheory.com/en-us/faq . El rango ideal que da el propio artículo es 12 a 20 Splats. Los puntos dependen de tu FC máxima, que se estima por edad al principio y luego por tus entrenamientos; el socio puede fijarla a mano: https://www.orangetheory.com/en-us/app-faq (sección "Max HR & Splat Points FAQ").
- Conducta que busca (declarada por OTF): esfuerzo individualizado, no competencia: "The more Splats you have doesn't put you in first, second, or third place ... We have benchmarks and challenges, but that's about you versus you. Orangetheory is absolutely not a competition." y "No one is paying attention to your stats on the screen (except for your coach)": https://www.orangetheory.com/en-us/articles/10-things-we-bet-you-didn-t-know-about-orangetheory-fitness . Que el artículo tenga que desmentir el miedo a "ser el más lento" es evidencia indirecta de que ese temor existe (inferencia mía).
- Muestra nombre: sí al aproximarse a la cinta, el monitor inicia reconocimiento de nombre y el socio lo confirma en la pantalla de la cinta (nota de prensa de lanzamiento de OTbeat Burn/OTconnect; el texto que bajé no trae fecha visible, la búsqueda la ubica en 2018): https://prnewswire.com/news-releases/the-future-of-fitness-orangetheory-unveils-new-technology-enhancements-300723548.html . Una reseña crítica de blog dice que las pantallas muestran nombre y FC: https://www.zoofit.net/an-honest-critique-of-orange-theory-fitness/ (blog personal, no oficial).
- Cómo se oculta: NO VERIFICADO. No encontré ninguna opción documentada de ocultar nombre o stats de las pantallas del estudio, ni en el FAQ de la app, ni en el FAQ web, ni en la política de privacidad (https://orangetheory.com/en-us/privacy-policy). Lo único documentado: se requiere un monitor de FC (se compra o se alquila uno de préstamo por una tarifa diaria, "we rent loaner monitors"): https://form.jotform.com/211675115040040 . Qué pasa si alguien no quiere salir en pantalla: NO VERIFICADO.
- Quién queda afuera: el monitor es necesario para ver tus datos en pantalla y la experiencia de Apple Watch es de pago: "Feature is available at participating Orangetheory studios for additional fee, or as an in-app purchase": https://itunes.apple.com/lookup?id=1424351827&country=us
- Quejas/elogios textuales de usuarios sobre las pantallas: no encontré reseñas de la app que hablen de las pantallas del estudio (la reseña de blog citada solo menciona que el monitor no le leía bien la FC; es dato débil).
- Costo para el staff: la pantalla corre sola con el monitor; el coach la mira para ajustar la intensidad (el FAQ oficial dice "our fitness coaches lead the workout to prevent you from over or under training", https://www.orangetheory.com/en-us/faq ).
- Evidencia de que funciona: marketing de OTF (EPOC, "Orange Effect"). La cifra "8,6% menos grasa y 2,6% más músculo con 18 clases en 8 semanas" proviene de "internal Orangetheory data from over 3,000 members who participated in an 8-week Transformation Challenge" (autoselección: gente que se anotó y pagó): https://www.orangetheory.com/en-us/events/transformation-challenge . No es evidencia de efecto de la pantalla.

---

## 2. Reconocimiento entre pares

### 2.1 SugarWOD: fist bumps y comentarios

- Regla exacta: desde "Results" bajo la descripción del workout, tocás un atleta y desde ahí le das fist bump o comentás; también hay comentarios generales al pie de la pizarra: https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/203365028-How-do-I-add-a-Fist-Bump-or-Comment- . Ejemplos oficiales de uso: "See someone who achieved a PR today? Give them a fist bump to celebrate their accomplishment."
- Amistad: se manda solicitud y la otra persona acepta; la relación es de ida y vuelta (ven actividad mutua); el "Friends Feed" se filtra por "Friends at Your Box", "Friends at Other Boxes" o "All Friends": https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/115008971788-What-does-it-mean-to-be-Friends-in-SugarWOD- . Es decir: el reconocimiento puede cruzar sedes, no solo la sede propia.
- Qué dispara notificación: la ayuda oficial solo documenta la notificación push de "workout publicado" (se puede apagar en la app): https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/360061502474-Setting-Up-Push-Notifications- . Las reseñas muestran que existe una bandeja de notificaciones con fist bumps y comentarios: "fist-bump notifications don't clear unless you close and restart the [app]" (2025-04-21, v8.3, 1 estrella) y "I've received comments and fists from gym members on my scores" sin que aparezca la notificación (2024-05-06, v7.7, 1 estrella). Regla de cuándo hay push social: NO VERIFICADO.
- Conducta que busca: que la comunidad siga después de clase: "continue the workout celebration even after you've left the gym": https://www.sugarwod.com/athlete-features/
- Quién queda afuera: quien tiene visibilidad "solo yo" o "amigos" (ver 1.1). Para los dueños, el sitio ofrece analítica de aislamiento: "See which athletes are the social 'hub' of your gym and which may be feeling left out": https://www.sugarwod.com/owner-features/
- Quejas textuales (todas reseñas del App Store, feed 665516348):
  - Fist bump atado a abrir el resultado: "Every time I am forced to click into someone's workout for just trying to give them a fist bump makes...me want to drop a heavy barbell on my head" (2024-06-22, v7.7.6, 3 estrellas); "Just let me fist bump my gym homies without going into their wod log" (2024-06-12, v7.7.4, 2 estrellas).
  - Duplicados: "fist bumping other people's workout can result in 2-6 duplications" (2024-05-03, v7.7, 1 estrella).
  - GIFs: "update 7.8.1 removed the ability to post GIFs. whoever green lighted that change, probably doesn't fist bump their friends." (2025-01-14, v7.8.1, 1 estrella). La ayuda oficial tenía un artículo "Using GIFs in SugarWOD" (https://web.archive.org/web/2023/https://help.sugarwod.com/hc/en-us/categories/115001764508-FAQs ). Que GIFs hayan sido quitados: respaldado solo por esta reseña; el proveedor no lo anunció (que yo haya encontrado).
- Elogios textuales: "SugarWOD has provided there so much more cross communication between the athletes from the different classes, it's actually amazing. Fist bumps are flying all over the place!" (texto en la descripción oficial de la ficha del App Store: https://itunes.apple.com/lookup?id=665516348&country=us ; es un testimonio elegido por el proveedor). Dato de marketing: "Athletes have even given each other more than 35 million fist bumps" (misma ficha).
- Costo para el staff: ninguno documentado; es entre atletas.
- Evidencia de que funciona: marketing; sin medición independiente.

### 2.2 Wodify: likes y comentarios

- Regla exacta: en el leaderboard se puede dar like (la reseña de 2021 habla de "swipe to like") y comentar; los comentarios no se pueden editar, solo borrar el propio; el admin no puede borrar comentarios ajenos y los inapropiados se reportan a Wodify Support: https://help.wodify.com/hc/en-us/articles/208738608-Manage-Comments-and-Likes-on-Leaderboard . Requiere Perform.
- Qué dispara notificación: la ayuda lista "Announcements, Chat messages, and likes & comments on workouts" como las notificaciones de la app; el usuario elige tipos en Ajustes > Push Notifications: https://help.wodify.com/hc/en-us/articles/38989003242519-Mobile-App-Notifications
- Nuevo (2026-11): "Community Boards" con reacciones y respuestas, ver 8 (cronología) y 3.
- Quejas textuales: "Now it's a two step process on every individual to like their performance. Please streamline that." (2021-11-17, v130.11, 2 estrellas).
- Quién queda afuera: menores de 18 y quien el gimnasio bloquea (se desactiva "Allowed to Like and Comment" por cliente): https://help.wodify.com/hc/en-us/articles/208738608-Manage-Comments-and-Likes-on-Leaderboard
- Costo para el staff: moderación por perfil, a mano.

---

## 3. Hitos por asistencia

### 3.1 Wodify Milestones (la mecánica más completa que encontré, y la más nueva)

- Estado: Beta desde el 2026-10-16 (https://help.wodify.com/hc/en-us/articles/44272423521687) y disponibilidad general anunciada el 2026-11-13: "Milestones — Give members something to work toward and a reason to celebrate. Clients can track the milestones they've earned, cheer on others and share their wins with the world": https://help.wodify.com/hc/en-us/articles/44974960433431
- Regla exacta (artículo "Understanding Milestones", actualizado 2026-11-23): https://help.wodify.com/hc/en-us/articles/44455432932887-Understanding-Milestones
  - Planes: solo Accelerate y Ultimate (queda detrás de pago). El sitio de precios muestra Essentials / Accelerate / Ultimate y Perform dentro de Ultimate: https://www.wodify.com/pricing (no muestra precios fijos: ofrece "$100 off every month" por demo hasta el 30-nov).
  - Tipos: Asistencia (sign-ins a programas o servicios elegidos), "Client For" (días como cliente, para segmentos), Racha semanal (semanas consecutivas) y "Sessions Coached" para coaches. Ejemplo oficial de la ayuda: hitos en 100, 250 y 500 sign-ins.
  - Cuenta el pasado: al sincronizar, "Clients who already meet a threshold will be credited". Cada gimnasio define umbrales y el diseño del badge.
  - Se basa en sign-ins: "Milestones are only as accurate as your sign-ins". Una ausencia o un no-show no suma.
  - Dónde se ve: pestaña "Achievements" del perfil (permanente); insignia en el avatar el día que se gana y el día siguiente; "Spotlight" en el panel y en la pantalla de inicio de la app, y en el detalle de cada clase (alcanza a quienes reservaron o están firmados en esa clase): hitos de ayer/hoy y cumpleaños; en el panel y el inicio, también cumpleaños y aniversarios de la próxima semana.
  - Visibilidad por grupo: "Everyone" (los clientes ven los hitos de otros clientes) o "Coaches in Core Only" (los clientes no ven ni los propios). Esa es la opción de privacidad/opt-out, pero se fija por grupo de hitos y por gimnasio, no por socio. Si el socio puede ocultarse de la lista de cumpleaños del Spotlight: NO VERIFICADO.
- Conducta que busca: "gamify, recognize, and reward your clients for showing up and sticking with their fitness journey" (mismo artículo).
- Quién queda afuera: quien no hace sign-in (olvidos) no suma; los hitos dependen de segmentos y programas elegidos. Qué hicieron: crédito retroactivo y posibilidad de sincronizar. Sin función específica para quien viaja o se congela (NO VERIFICADO).
- Costo para el staff: configurar grupos y umbrales una vez; después automático. El costo real es la disciplina de sign-in. Consejo oficial de uso para coaches: "Check the class detail Spotlight before class starts so you can give a shout-out to anyone celebrating a milestone or birthday."
- Evidencia de que funciona: ninguna medida; es de ayer. Las citas de dueños en la página de retención son marketing: https://www.wodify.com/use-cases/retain-clients

### 3.2 Wodify Weekly Streaks (más antigua, en todos los planes)

- Regla exacta: semanas de lunes a domingo; un sign-in a una clase o cita en la semana suma; se muestra una llama con el largo de la racha; se rompe si pasa una semana sin ningún sign-in; "Forgot to sign-in? ... your streak will automatically adjust" si se firma después o con ayuda del admin; es por negocio, no entre sedes; se comparte como imagen: https://help.wodify.com/hc/en-us/articles/26748925527959-Learn-about-Weekly-Streaks . Desde sep 2025 cuenta clases y citas: https://help.wodify.com/hc/en-us/articles/34780407417751
- Planes: Grow, Promote, Free Unlimited, Essentials, Accelerate y Ultimate (todos).
- Opt-out: el gimnasio puede apagar las rachas para todos; "There is no functionality to turn off weekly streaks for individual members at this time." (mismo artículo).
- Justificación declarada por el proveedor: "People are naturally competitive creatures ... a Duolingo learning streak or a Snapchat streak" (mismo artículo): es un argumento de diseño del proveedor, no evidencia.
- Quién queda afuera: quien no puede ir cada semana (viaje, lesión). Qué hicieron: nada documentado salvo el ajuste por sign-in tardío.
- Costo para el staff: ninguno aparte del sign-in. Un recordatorio automático "Encourage Attendance to Protect Streak" y "Notifications for Lost Streaks" existe como receta de workflow: https://help.wodify.com/hc/en-us/articles/20946146922903-Explore-Wodify-Workflow-Recipe-Index
- Evidencia de que funciona: cita de dueño (marketing): "I had a member come up to me ... 'Did you know that I have a 90-week streak?' ... She was so proud": https://www.wodify.com/use-cases/retain-clients

### 3.3 Orangetheory: Total Class Count

- Regla exacta (FAQ oficial): suma 1 por clase elegible completada; se refleja 24 horas después; cuentan todas las clases del cronograma del estudio (en estudio y al aire libre) pero NO los entrenamientos "At Home" o fuera del estudio hechos con la app; cambiar o congelar la membresía o cambiar de estudio no borra el conteo; clases en otros estudios cuentan; no usar el monitor no impide que cuente; las clases canceladas (early o late) no cuentan; las discrepancias se corrigen con un ticket de soporte: https://www.orangetheory.com/en-us/app-faq (sección "Total Class Count"). Ojo: lo que cuenta es lo que el estudio registró como asistido (ver nota de check-in en el apartado 0).
- Celebración en el estudio (100/250/500/1000), quién la anuncia, qué recibe el socio: NO VERIFICADO en fuente primaria. Busqué en el sitio y en los términos de promoción de OTF y no hay programa corporativo de hitos de clases publicado. Lo único de segunda mano: un resultado de buscador sobre un hilo de Reddit (título del hilo en la URL: "brag_board_not_updating", enero 2025, https://axebps-redlib.hf.space/r/orangetheory/comments/1idauby/brag_board_not_updating ) que, según el resumen, dice que el conteo de la app se queda atrás del de los estudios y que los socios avisan al frente para que el estudio no se pierda el hito. No pude abrir el hilo (el espejo estaba caído): tratalo como NO VERIFICADO.
- Quejas textuales (App Store, feed 1424351827):
  - "The class counter stopped working so it missed capturing my 1500th class." (2024-10-10, v4.3.3, 1 estrella).
  - "There's no sinking the class count is always wrong" (2026-02-12, v5.2.0, 4 estrellas).
  - "I can't find my class count easily anymore ... I want to see my stats upfront, your promotion should be secondary." (2026-06-03, v5.5.1, 3 estrellas).
  - "I never understood why the class count isn't also in the stats, it's in the most random area." (2024-10-14, v4.3.3, 1 estrella).
  - Feed: https://itunes.apple.com/us/rss/customerreviews/page=N/id=1424351827/sortby=mostrecent/json
- Costo para el staff: el staff debe hacer check-in correcto (ver nota del apartado 0) y arreglar discrepancias; el socio abre tickets de soporte.
- Evidencia de que funciona: ninguna publicada.

### 3.4 Hitos en boxes (práctica local, no del software)

- Triangle CrossFit: reconoce a los miembros en 100, 250, 500 y 1K+ clases, y menciona además un "Committed Club" y un "225 Club"; el socio debe "log your attendance in your ZenPlanner App ... so you'll get credit": https://trianglecrossfit.com/tcf-milestones/ (página publicada 2025-09-22 según su metadato).
- Fit2Live (Ann Arbor): remera personalizada por hito (100, 250, 500, 750, 1000, 1500, 2000, 2500, 3000 clases); placa en la pared a las 1000; banner a las 2000; ceremonia post-clase; a los 3000 un benchmark en el cumpleaños. Cómo se enteran: "You'll be notified by Sasha ... She'll find the next class you're coming to, snap a quick pic of your milestone and a round of applause from the class you're in"; cada trimestre se anuncian los nuevos miembros por mail, Facebook y celebración en clase, y se publica el ranking trimestral de asistencia total ("TOTAL CLASS ATTENDANCE leaderboard"). El "Committed Club" antiguo se mantiene como 20 clases en un mes, con reconocimiento en newsletter y pizarra y sorteo anual de un desafío nutricional gratis por cada mes logrado: https://fit2livegym.com/the-fit2live-milestone-program/ (metadato 2025-09-22; quienes llevan más de 10 años se "grandfather" en el club de 2000).
- Costo para el staff: alto y manual en Fit2Live (una persona detecta el hito, saca foto, aplaude en clase, hace placas y remeras). Esa es la tarea que Wodify automatiza.
- Regla "típica" del Committed Club: lo único que verifiqué es la de Fit2Live (20 clases en un mes). No tengo una fuente que establezca un estándar de la industria.
- Evidencia de que funciona: ninguna; ambos boxes lo presentan con lenguaje motivacional.

### 3.4b Campanas de récord personal

- NO encontré campana física documentada en los productos revisados. Sí hay celebración digital de PR: SugarWOD calcula PRs automáticamente ("PRs are automatically calculated so you can see your progress and celebrate improvements!", https://www.sugarwod.com/athlete-features/) y los usuarios reseñan el mensaje "I am awesome" con confeti al batir un PR (testimonios del mismo sitio). Wodify tiene pestaña de récords personales con rachas desde feb 2025: https://help.wodify.com/hc/en-us/articles/30142753403543 , y automatiza saludos por PR con postales vía AMcards (página de retención, marketing).

---

## 4. Niveles, insignias, estatus

- Wodify: insignias de hitos (3.1), llama de racha (3.2), y para empleados insignias de "Sessions Coached". Visibles en avatar 24-48 horas y para siempre en la pestaña Achievements.
- SugarWOD: no encontré niveles ni rangos para atletas. Lo que existe es un permiso con distintivo "COACH" para el staff: https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/360035947514-Gym-Access-What-controls-do-I-have-
- Orangetheory: no hay sistema de rangos publicado. Lo más cercano: el conteo de clases en la app y, por desafío, un ícono por "Signature Challenge o Benchmark" en el Challenge Tracker que aparece gris hasta que participás (https://www.orangetheory.com/en-us/app-faq, sección Challenge Tracker). Estatus visible en la sede: NO VERIFICADO.
- Estatus en Wodify por segmentos de cliente: On-Ramp, Active, Suspended, Inactive (ciclo de vida, no estatus social): https://help.wodify.com/hc/en-us/articles/208738678-Understand-the-Client-Status

---

## 5. Desafíos y eventos

### 5.1 Orangetheory (términos oficiales 2026)

Fuente: https://www.orangetheory.com/en-us/promotion-terms (descargado el 2026-11-26) y la copia de Wayback del 2026-02-21: http://web.archive.org/web/20260221235001/https://www.orangetheory.com/en-us/promotion-terms

| Evento | Fechas 2026 | Quién participa | Costo | Regla de logro | Premio |
|---|---|---|---|---|---|
| Transformation Challenge | 26-ene a 22-mar (8 semanas); inscripción 15-dic-2025 a 8-feb | Socios recurrentes, packs, Healthcare Advantage; clases en cualquier estudio | USD 35 (más clases normales) | Dos escaneos InBody en el mismo estudio de inscripción (el inicial antes de la primera clase; el final entre 19 y 22 de marzo); 1 clase por día cuenta para el total semanal | Los términos 2026 no declaran premios |
| Season of Strength | 1-jun a 26-jul (8 semanas); inscripción 1-may a 14-jun | Mismos | USD 35 | Dos escaneos InBody; 1 clase por día | Los términos no declaran premios |
| Marathon Month | 1 al 31 de agosto; inscripción 15-jul a 15-ago | Socios, packs, partners | USD 15 | Comprometerse antes a media maratón, maratón o ultramaratón; distancia registrada en el estudio en el Challenge Tracker; 1 clase por día; el calentamiento no cuenta | Un par de medias (incluido en la tarifa) |
| DriTri | 1-sep a 31-dic, cada estudio decide si lo hace y qué día | Todos los socios | USD 25 por evento (USD 20 por persona en equipo) | No definido en los términos | No definido |
| Hell Week | 24 al 31 de octubre; inscripción 1 a 28 de oct (en app o MBO) | Todos los socios | USD 20 | 4 de 8 clases (1 por día) | Una remera o una musculosa |
| Pase Hell Week para no socios | compra 1 a 28 oct, uso 24-31 oct | Solo no socios | USD 39 | 2 clases por día durante la semana | Mismo premio si completa 4 de 8 |
| 12 Days of Fitness | 1 al 12 de diciembre; inscripción 15-nov a 7-dic | Todos | los términos no indican tarifa | 6 clases (1 por día) | Una gorra |

- Reglas comunes: "globally coordinated event executed at the local studio level"; solo ciertas clases cuentan (Orange 60/90, Strength 50, Tread 50; Marathon Month excluye Strength 50 y Open Studio); la inscripción por app/MBO o en el estudio. La inscripción al Transformation Challenge incluye consentimiento a emails semanales, con baja por mail a un correo legal que tarda 7-10 días.
- Quién registra la participación: el estudio carga los resultados de desafíos en la app "Challenge Tracker"; el FAQ oficial reconoce errores de selección de nombre y dice que se corrigen por ticket solo dentro de los 45 días: https://www.orangetheory.com/en-us/app-faq (sección Challenge Tracker). Es un costo operativo del staff, manual.
- Entre estudios o por estudio: los eventos son globales pero ejecutados por cada estudio; se puede completar en cualquier estudio. Los ganadores del Transformation Challenge se definían por estudio: en 2021, el hombre y la mujer con mayor porcentaje relativo de grasa corporal perdida (en estudios sin InBody, porcentaje de peso perdido); el criterio cambió de peso perdido a composición corporal "last year" (2020): https://www.orangetheory.com/en-us/articles/how-signing-up-for-the-transformation-challenge-can-change-your . En 2022 el requisito era 3 clases por semana durante 6 de las 8 semanas y la nota de OTF insistía en "it really is all about you competing with yourself": https://www.orangetheory.com/en-us/articles/transformation-challenge-10-ways-to-make-it-work-to-make-it-yo . Los términos 2026 ya no mencionan el requisito de 3 por semana ni el criterio de ganador: NO VERIFICADO si cambió o si lo definen los estudios.
- Quién queda afuera: quien no paga la inscripción; menores de 18 necesitan consentimiento del tutor para InBody; el InBody es "for additional fee" en estudios participantes (ficha de la app). Qué hicieron: el mensaje oficial de "compite contra vos mismo" y que los entrenadores puedan "dial down intensity" (artículo 2022); además un pase de no socio para Hell Week.
- Privacidad: el desafío implica consentir comunicación semanal y escaneos corporales con formulario de consentimiento; ver https://www.orangetheory.com/en-us/promotion-terms.
- Costo para el staff: alto. Registro, escaneos InBody, carga en Challenge Tracker, y (en 2021) una reunión privada de 10 a 15 minutos con el coach por socio inscripto: "It's a huge deal, this 10- to 15-minute private meeting" (https://www.orangetheory.com/en-us/articles/how-signing-up-for-the-transformation-challenge-can-change-your ).
- Evidencia de que funciona: la cifra de 8,6% de grasa es marketing con datos internos de autoseleccionados (ver 1.3). No hay datos de retención posteriores al desafío.

### 5.2 Wodify

- Wodify Rise (desafíos de estilo de vida con puntos y un leaderboard único): según un competidor (MasterHealth), terminó su soporte el 2023-12-31; no encontré comunicado oficial de Wodify: NO VERIFICADO. https://masterhealth.care/articles/category/featured/ . Caso de Wodify (casestudies.com): un box reportó +63% de participación en desafíos con Rise: https://www.casestudies.com/company/wodify/case-study/street-parking-customer-case-study (caso del proveedor).
- Hoy: "Media Library Dynamic Pages" sirven para páginas de eventos y desafíos (What's New 2025-05-16: https://help.wodify.com/hc/en-us/articles/32204892465047 ); "Custom Fields" para formularios (2026-10-30). Lista de quiénes van a un evento: no encontré una función nativa de desafíos en Wodify Core ahora (NO VERIFICADO).

### 5.3 SugarWOD

- Sin módulo de desafíos ni de eventos documentado. El sitio habla de "benchmarks" y del leaderboard; el calendario/inscripciones están afuera (SugarWOD no hace operaciones). NO VERIFICADO que no exista algo en el panel de dueños.

---

## 6. Penalizaciones

### 6.1 Orangetheory (solo económicas/de crédito de sesión; sin resta de puntos)

- Regla exacta (plantilla "Rules & Policies" que usan franquicias, versión "Last Updated: January 23rd, 2019"): "We enforce a strict 8-hour class cancellation policy. If you reserve a place in a class but fail to cancel 8 hours in advance and fail to show up for the class, you may forfeit a membership or package session or ... your credit card on file may be charged the amount for an additional session"; posible recargo del estudio; "strict late arrival policy: more than 5 minutes late ... you may not be permitted to enter"; lista de espera: si se libera un lugar con al menos 8 horas de anticipación se agrega automáticamente y, si no vas, "may forfeit a membership or package session": https://form.jotform.com/211675115040040 . La política es de cada franquiciado (el documento dice que el franquiciador no es parte de ese contrato).
- Un contrato de membresía real de un estudio (Harker Heights, TX): Premier ilimitada USD 129 a 159 según nivel; "Late cancellations & no shows charged @ $12"; Basic y Elite cobran USD 18 por sesión adicional; la cancelación de la membresía rige 30 días después de recibida y las clases no usadas del mes se pierden: https://form.jotform.com/251383966397170 y https://form.jotform.com/251553819811157 . Es el precio de un estudio, no el estándar de la marca (los precios varían por estudio).
- Cómo se comunica: la app muestra reservas y el estudio marca asistencia en Mindbody; no encontré un aviso previo en la app antes de entrar en la ventana tardía (en Wodify sí, ver 6.2). NO VERIFICADO para OTF.
- Excepciones: no documentadas. Lo que sí hace la app: una clase cancelada (early o late) no suma al conteo de clases (FAQ oficial de la app).
- Reacción de los socios (App Store, feed 1424351827): "I cancelled on time but still got charged with a late cancel." (2024-10-13, v4.3.3, 1 estrella); "I guess it's in their best interest to confuse people so that they collect more late cancel fines." (2024-10-16, v4.3.3, 1 estrella); "I keep cancelling the wrong days and then get charged." (2024-10-20, v4.3.3, 2 estrellas); "app showing that I scheduled classes I never booked ... charged a $12 no-show fee. Staff treated it as a non-issue" (2025-12-17, v5.1.0, 1 estrella). Son quejas del rediseño de la app de octubre 2024 y de errores de datos, no de la política en sí.
- ¿Resta de puntos o estatus por faltar? No: la penalización documentada es dinero o pérdida de una sesión. OTF no tiene puntos de asistencia a los que restar.

### 6.2 Wodify (configurable por el gimnasio)

- Regla exacta: el gimnasio fija una ventana de cancelación; una cancelación dentro de ella es "Late Cancellation" y el gimnasio elige (a) que cuente contra el límite de asistencia del socio ("Member Will Lose a Session") y/o (b) cobrar una tarifa automática; el no-show se marca solo si el cliente no hizo sign-in una hora después de terminar la clase; con "sign back in" la factura se anula (si no está pagada) o se devuelve (si ya está pagada); la factura se genera al instante pero el cobro corre en el proceso nocturno de las 12:01 AM; se pueden mandar emails automáticos: https://help.wodify.com/hc/en-us/articles/209426167-Configure-Late-Cancellation-No-Show-Settings-for-Classes-Appointments
- Comunicación: desde enero 2026 el cliente ve una advertencia al reservar o cancelar dentro de la ventana si va a haber penalidad ("Late Cancel Penalty Warning for Clients"): https://help.wodify.com/hc/en-us/articles/37530212119575 . En enero 2026 también se puede marcar no-show en el Kiosk+ durante la clase: https://help.wodify.com/hc/en-us/articles/37884827378071
- Excepciones: el staff puede volver a firmar al cliente; se puede ajustar por clase.
- Reacción de socios (feed 1563729830): "I've been charged for failing to sign-in despite being in the class. It's not always checked by the coach. Make it optional for the gym ... a bit of a dark pattern." (2024-07-08, v183.1, 3 estrellas).
- ¿Resta de puntos/estatus? No hay resta, pero sí una interacción: los hitos y la racha cuentan solo sign-ins, así que reservar y faltar no suma (ver 3.1 y 3.2). La racha se rompe tras una semana sin sign-in.

### 6.3 SugarWOD
- No tiene reservas ni penalizaciones (no hace operaciones). NO aplica.

---

## 7. Recompensas a los más constantes

- Orangetheory: lo único verificado es el reembolso por referir (USD 50 de descuento en la mensualidad siguiente por cada nuevo Premier/Elite referido: https://www.orangetheory.com/en-us/promotion-terms ) y los premios por completar desafíos (remera, gorra, medias, ver 5.1). No encontré programa de lealtad por antigüedad ni por posición en pantalla (NO VERIFICADO; una página de terceros, https://loyaltyrewardco.com/orange-theory-fitness/ , no la abrí). La garantía de 30 días ("Not your thing after 30 days? ... we'll refund your money", para Premier con 12 sesiones en el primer mes: https://www.orangetheory.com/en-us/events/transformation-challenge ) es una promesa de captación, no una recompensa por constancia.
- Wodify: lo automatizable son pedidos de reseña/referido en umbrales (75 clases: reseña; 150: referido; 500: testimonio; para citas: 25/75/150), la "Google Review Booster" (después de 100 asistencias y luego cada 75: https://help.wodify.com/hc/en-us/articles/42871407571735 ) y postales por AMcards. Es decir: el "premio" es atención del dueño y a veces una acción comercial, no un descuento.
- Boxes: remeras, placas, banners, benchmark de cumpleaños, sorteo mensual por "Committed Club" (3.4).
- SugarWOD: ninguna recompensa a la constancia documentada.

---

## 8. Rol del entrenador y herramientas de retención para el dueño

### Orangetheory
- Qué ve el coach de cada socio: las estadísticas de la pantalla ("No one is paying attention ... (except for your coach)"); ratings de clase y coach que dejan los socios (dos preguntas, opcionales, una por clase, no se pueden modificar: https://www.orangetheory.com/en-us/app-faq ). Historial/asistencia/cumpleaños en una vista de coach: NO VERIFICADO.
- Reconocimiento que puede hacer: el artículo oficial lo describe como cultura ("high-five and clap at the end of class", "We celebrate the wins": https://www.orangetheory.com/en-us/articles/10-things-we-bet-you-didn-t-know-about-orangetheory-fitness ) y, en la inscripción al Transformation Challenge, una reunión 1 a 1 de 10 a 15 minutos para fijar metas (artículo 2021).
- Carga: ver costo de desafíos (5.1).

### Wodify
- Retain: marca clientes en riesgo con un aro rojo y una lista (People > Retain) con las 2 a 5 razones principales, días desde la última asistencia, asistencias en 90 días, teléfono/email, "Log Contact" (llamada/reunión/email), posponer (snooze) y niveles de riesgo (los 10%, 20% o 30% más en riesgo; el predeterminado es 10%): https://help.wodify.com/hc/en-us/articles/10064247597847-Understand-Wodify-Retain . Reglas de higiene: "All members who come to class must sign into class": el modelo solo es tan bueno como los sign-ins. Afirmación del proveedor del 2026-08-21: "Retain now predicts at-risk members with 87% accuracy, up from 56%": https://help.wodify.com/hc/en-us/articles/42871407571735 (dato del proveedor, sin metodología pública).
- Workflows automáticos: receta "Client without Recent Sign-ins in 14 Days" (diaria, 1 contacto, 1 tarea); "Welcome Series: 30 Day On-Ramp Nurture" (6 contactos, 3 tareas, 28 días); "Membership Momentum" a 60 y 90 días (5 y 13 contactos); hitos y rachas; "Daily Brief" con hitos de clientes por Slack o email (feb 2026): https://help.wodify.com/hc/en-us/articles/20946146922903-Explore-Wodify-Workflow-Recipe-Index y https://help.wodify.com/hc/en-us/articles/38167853976215
- Vista de coach: "Spotlight" en el detalle de la clase con hitos y cumpleaños de los reservados; en Coach View el coach puede agregar/quitar asistentes y firmar; acciones de reconocimiento: "give a shout-out" (consejo oficial): https://help.wodify.com/hc/en-us/articles/44455432932887 y https://help.wodify.com/hc/en-us/articles/24826329226007-Manage-Classes-in-Coach-View
- Moderación: los coaches no pueden borrar comentarios ajenos del leaderboard; en Community Boards el staff sí puede moderar.
- Carga: media; depende de mantener bien los sign-ins y los segmentos.

### SugarWOD
- Ve "participación y performance" de atletas y qué atletas son el "hub" social o están "feeling left out", y si los coaches comunican: https://www.sugarwod.com/owner-features/ . Alertas de riesgo y mensajes automáticos: no encontrados (NO VERIFICADO; SugarWOD declara que no hace operaciones).
- Coach puede ver notas de coaches y futuros workouts; el dueño controla accesos, fechas de vencimiento por atleta y pistas privadas: https://web.archive.org/web/2025/https://help.sugarwod.com/hc/en-us/articles/360035947514-Gym-Access-What-controls-do-I-have-

---

## 9. Primer mes del socio nuevo

- Orangetheory: primera clase gratis para nuevos (valor mínimo declarado USD 28 en promociones y USD 35 en el pie del sitio; precios por estudio); llegar 15 minutos antes para que el staff explique el equipo; sugerencia de venir acompañado ("Having social support ... can be a really positive experience"): https://www.orangetheory.com/en-us/articles/your-brain-before-first-class . Hitos tempranos: ninguno publicado. La "garantía" de 30 días y precios de primer mes (USD 99 en junio 2026; 50% off los dos primeros meses en oct a nov) están en https://www.orangetheory.com/en-us/promotion-terms . Los términos de OTF dicen "non-member includes first time guests, missed guests, and former members": existe el concepto de "missed guest" (quien reservó la primera clase y no fue): NO VERIFICADO qué seguimiento se hace.
- Wodify: estado "On-Ramp" (nuevo cliente) con receta de 28 días de comunicación, y 60 y 90 días de "Membership Momentum": https://help.wodify.com/hc/en-us/articles/208738678-Understand-the-Client-Status y el índice de recetas citado. Programas tipo "Foundations" propiamente dichos: no encontré un módulo nativo; "Progression Certificates" existen como función (https://help.wodify.com/hc/en-us/articles/40073657598615-Progression-Certificates , sin abrir).
- SugarWOD: no documentado.

---

## 10. Cronología de funciones de comunidad (agregadas, cambiadas, quitadas o puestas detrás de pago)

| Fecha | Producto | Cambio | Reacción | Fuente |
|---|---|---|---|---|
| 2013-07-03 | SugarWOD | Primera versión en App Store | n/d | https://itunes.apple.com/lookup?id=665516348&country=us |
| 2019-05-16 | SugarWOD | Daxko lo adquiere | n/d | https://prnewswire.com/news-releases/daxko-acquires-sugarwod-to-become-the-unrivaled-software-provider-for-affiliate-gyms-300851711.html (fecha vía resumen del buscador) |
| 2020 | OTF | El criterio de ganador del Transformation Challenge pasa de peso perdido a composición corporal | "positive reception" según OTF | artículo OTF 2021 citado en 5.1 |
| 2021-06 a 2022-11 | Wodify | App nueva del cliente con leaderboard y "swipe to like"; luego rediseños | Reseñas: no se puede filtrar por todos los gimnasios (2021-10), "bring back the old leaderboard" (2022-03), leaderboard no carga (2022) | feed 1563729830 |
| 2022-04 | Wodify | Los cumpleaños se muestran por defecto en la pantalla principal | "Shares Private Info by Default ... Zero consideration put into user privacy." (2022-04-26, v137.5, 1 estrella) | feed 1563729830, página 6 |
| 2022-09 | Wodify | Aparece versión sin botón Rx/Scaled en la nueva app | "Disappearing RX button" (2022-09-21, v145.1, 1 estrella) | feed 1563729830 |
| ~2023 | Wodify | Quitada la lista de quién asiste a una clase (según un usuario) | "See who's attending classes (this used to be a feature). For privacy reasons, I understand why it was turned off" (2023-10-04, v162.1) | feed 1563729830, página 2 (un solo usuario) |
| 2023-12-31 | Wodify | Fin de soporte de Wodify Rise (según un competidor) | n/d | https://masterhealth.care/articles/category/featured/ |
| 2024-10-09 | OTF | Rediseño de la app (v4.3.3) | Mayoría de las reseñas de 1 a 2 estrellas de esa semana: calendario, tamaño de letra, multas por cancelación tardía, conteo de clases | feed 1424351827 |
| 2025-01 | SugarWOD | v7.8.1 habría eliminado los GIFs en comentarios | "where the gifs at" (2025-01-14, 1 estrella) | feed 665516348 |
| 2025-02-21 | Wodify | Pestaña de récords personales con rachas semanales en la app | n/d | https://help.wodify.com/hc/en-us/articles/30142753403543 |
| 2025-09-05 | Wodify | Rachas cuentan clases y citas; nuevo "Social Media Share" de rendimiento y racha | n/d | https://help.wodify.com/hc/en-us/articles/34780407417751 |
| 2026-01-09 | Wodify | Advertencia al cliente antes de una cancelación tardía con penalidad | n/d | https://help.wodify.com/hc/en-us/articles/37530212119575 |
| 2026-06-03 | OTF | Pantalla de inicio de la app llena de promociones | "I can't find my class count easily anymore" (v5.5.1, 3 estrellas) | feed 1424351827 |
| 2026-07-24 | Wodify | "Show or Hide Class Attendance by Program" (configurable por programa) | n/d | https://help.wodify.com/hc/en-us/articles/42155352694295 |
| 2026-08 | OTF | App de Apple Watch independiente (reemplaza OTbeat Link) con errores de escritura duplicada en Apple Health | Reseña 2026-08-28, v5.7.1, 2 estrellas | feed 1424351827 |
| 2026-08-21 | Wodify | Retain reelaborado y Google Review Booster | n/d | https://help.wodify.com/hc/en-us/articles/42871407571735 |
| 2026-10-16 | Wodify | Milestones en beta (solo clientes del programa beta) | n/d | https://help.wodify.com/hc/en-us/articles/44272423521687 |
| 2026-11-13 | Wodify | Milestones disponible (planes Accelerate y Ultimate) y Community Boards en beta (tablero "Social Feed" y "Employees" desde Essentials; tableros propios en Accelerate/Ultimate) | Sin reseñas todavía | https://help.wodify.com/hc/en-us/articles/44974960433431 y https://help.wodify.com/hc/en-us/articles/44859282179863 |

Funciones detrás de pago: Wodify Milestones (Accelerate y Ultimate), Community Boards propios (Accelerate y Ultimate), leaderboard y likes/comentarios (add-on Perform, incluido en Ultimate); rachas semanales en todos los planes. SugarWOD cobra al gimnasio por atletas registrados, "No contracts, cancel anytime", y la app es gratis para el atleta ("Take your (free) SugarWOD app and data with you if you change gyms"): https://www.sugarwod.com/pricing/ y https://www.sugarwod.com/athlete-features/ . Orangetheory: monitor de FC y Apple Watch tienen costo adicional; InBody "additional fee"; desafíos con tarifa de inscripción (5.1).

---

## 11. Cierre

### 11.1 Tabla mecánica x producto (fuerza de la evidencia sobre cómo funciona la regla y su costo; NO es evidencia de eficacia, que es baja o ausente en todos)

| Mecánica | Orangetheory | SugarWOD | Wodify |
|---|---|---|---|
| Ranking entre compañeros | Media (pantallas existen: FAQ y artículo oficial; reglas de nombre/ocultar: ausente) | Alta (ayuda oficial: pizarrón por gimnasio/día, orden, visibilidad de 4 niveles; Rx vs escalado: baja) | Media (ayuda sobre ocultar y género: alta; ordenamiento y filtros: ausente) |
| Reconocimiento entre pares (fist bump/like) | Ausente (no hay mecánica digital entre socios; solo cultura en clase) | Alta (ayuda oficial) pero notificaciones: baja | Media (ayuda oficial de likes y comentarios; reglas de push: baja) |
| Hitos por asistencia | Baja (conteo oficial en app; celebración en estudio: ausente en primaria) | Ausente (no tiene asistencia) | Alta (ayuda oficial detallada, fecha 2026-11-23; muy reciente, sin datos de uso) |
| Rachas | Ausente | Ausente | Alta (ayuda oficial) |
| Niveles/insignias | Baja (íconos de desafíos) | Baja (distintivo COACH) | Alta (badges de hitos; avatar 2 días) |
| Desafíos y eventos | Alta (términos oficiales 2026 completos) | Ausente | Baja (Rise discontinuado según tercero; hoy sin módulo verificado) |
| Penalizaciones | Media (plantilla de franquicia de 2019 y un contrato; no hay política corporativa) | Ausente (no aplica) | Alta (ayuda oficial) |
| Recompensas a los constantes | Baja (solo referidos y premios de desafío) | Ausente | Baja (automatizaciones de pedido de reseña; sin recompensa tangible nativa) |
| Rol del entrenador / retención del dueño | Baja (pocas pruebas de herramientas) | Baja (analítica "hub social" en la web de ventas) | Alta (Retain, workflows, Spotlight en la ayuda) |
| Primer mes | Media (primera clase gratis, llegar 15 min antes, garantía 30 días) | Ausente | Media (estado On-Ramp y receta de 28 días) |
| Cronología de cambios | Media (reseñas con versión) | Media (reseñas, sin notas de versión) | Alta ("What's New" oficiales) |

### 11.2 Lo que busqué y NO encontré

1. Cualquier hilo de Reddit o foro abierto por mí (bloqueado, ver apartado 0).
2. En Orangetheory: programa corporativo de hitos de 100/250/500/1000 clases, qué recibe el socio, quién los anuncia (solo segunda mano sin abrir); sistema de rangos; programa de lealtad por antigüedad; forma de ocultar nombre/estadísticas en las pantallas; vista del coach con historial, hitos y cumpleaños; seguimiento al "missed guest"; qué pasa con la política de cancelación a nivel corporativo (solo plantillas y contratos de estudios, y precios por estudio); premios del Transformation Challenge 2026 y criterio de ganador vigente.
3. En SugarWOD: ordenamiento Rx vs. escalado del pizarrón, separación por clase horaria, reglas de notificaciones sociales, desafíos, hitos, alertas de riesgo, precios por tramo (la página los trae en un componente que no se extrajo), y el artículo "What are the workout scoring options" (no archivado). Notas de versión por versión (el App Store solo expone la vigente).
4. En Wodify: artículo de ayuda sobre ordenamiento, filtros (clase, programa, género) y Rx vs. escalado del leaderboard de la app; si ocultarse con "My Results in Wodify App" también te saca de la pantalla del salón; si el socio puede ocultar su cumpleaños en el Spotlight; comunicado oficial del fin de Wodify Rise; fecha de lanzamiento de Weekly Streaks; precios de planes y de Perform (solo promoción "$100 off").
5. Datos independientes de retención o eficacia para cualquiera de las mecánicas.
6. Ficha de Google Play de Orangetheory y de Wodify (paquete no hallado).
7. PushPress: no lo necesité para contrastar; solo aparece como integración de SugarWOD y como competidor mencionado por Wodify.

### 11.3 Las 5 afirmaciones de este informe de las que estoy menos seguro

1. Que los hitos en estudios de Orangetheory se celebran de forma desigual y el conteo de la app se atrasa (hilo "brag_board_not_updating"): viene del resumen de un buscador sobre un hilo de Reddit que no pude abrir. Lo que sí está verificado es que existen quejas en el App Store de que el contador falló y no capturó el hito 1500 (2024-10-10).
2. Que SugarWOD quitó los GIFs en la v7.8.1 (enero 2025): descansa en una sola reseña de un usuario; no encontré aviso del proveedor.
3. Que Wodify tuvo una vez la lista de asistentes a clases y la apagó por privacidad: es el dicho de un usuario (2023-10-04); lo que sí confirma la ayuda oficial es que desde 2026-07-24 existe un ajuste para mostrar u ocultar quién asiste, por programa.
4. Que la política de cancelación de Orangetheory es 8 horas, con cargo de sesión o tarifa de USD 12: viene de la plantilla de reglas de una franquicia (versión de enero 2019) y de contratos de un estudio de Texas; la marca dice que cada estudio fija sus precios y no pude confirmar una política corporativa actual.
5. Que Wodify Rise terminó el 2023-12-31: lo afirma un competidor (MasterHealth) sin confirmación oficial de Wodify.

Otras cautelas menores: las cifras de marketing (600.000 atletas en el sitio de SugarWOD vs. 500.000 en la ficha de la tienda; "35 millones de fist bumps"; "5 veces por día"; "87% de precisión" de Retain) son del proveedor y no están auditadas.
