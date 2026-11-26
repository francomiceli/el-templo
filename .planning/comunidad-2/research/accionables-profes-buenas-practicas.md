# Accionables para el profe en la clase: cómo lo hacen otros servicios

Fecha de la investigación: 2026-11-26. Alcance: software de gimnasios/estudios, cadenas con protocolo, salud/deporte, coaching digital, hospitalidad, evidencia y privacidad.

## 0. Cómo leer este informe

- Regla de fuentes aplicada: centros de ayuda y documentación oficial primero; papers y guías clínicas; después reseñas; al final blogs de terceros.
- Marcas de confianza:
  - **[ABIERTA]**: abrí la página y leí el texto.
  - **[SNIPPET]**: solo vi el resumen del buscador; no pude abrir la página (403, 404 o redirección). Tratar como dato a confirmar.
  - **[TEARDOWN]**: dato tomado de `teardown-orangetheory-box.md` (investigación previa de este mismo directorio); yo no pude reabrir la fuente (Wodify devuelve 403).
  - **NO VERIFICADO**: lo no confirmado en fuente primaria.
- Reddit: probé una vez (`old.reddit.com`) y está bloqueado por la herramienta. No hay voz de foros de coaches en este informe; las "quejas" salen de pedidos de funciones, reseñas y advertencias de la propia documentación.
- Límite honesto: varias páginas de ayuda de Wodify, Mindbody y NSCA devolvieron 403/404. Donde dependo de snippets lo marco.
- Hallazgo transversal que conviene tener presente desde el principio: **casi ningún producto de software trae una "acción sugerida" escrita junto a la bandera.** Muestran el dato (ícono, etiqueta, nota) y la acción la pone el humano o la cadena en un manual aparte. La excepción más cercana es PushPress Member Intel (resumen en texto) y las recetas de Wodify (mensajes automáticos, no instrucciones al coach).

---

## 1. Fichas de casos

### Caso 1. Mariana Tek (roster del instructor en la app Biz)

**Motivos de agrupación (qué banderas hay).** Dos familias de etiquetas:
- *Reservation tags*, automáticas, aparecen en el roster: "First Reservation" (primera clase), "First Time At This Location", "First Time to Instructor", "Birthday", "Waiver missing", y marcas de canal de terceros (ClassPass, FitReserve, Gympass/Wellhub). [ABIERTA] https://support.marianatek.com/en/articles/2237603-what-are-reservations-and-user-tags
- *User tags*, manuales, las pone el staff en el perfil; sirven para segmentar y para promociones; el cliente no las ve. [ABIERTA] https://support.marianatek.com/en/collections/3367974-customer-tags
- Notas de perfil "pinned" (ancladas): si el cliente tiene una nota anclada aparece un indicador de nota en su reserva dentro del roster. [ABIERTA] https://support.marianatek.com/en/articles/9491826-how-do-i-manage-customer-notes-in-the-biz-app
- Notas de la clase (roster notes): hasta 140 caracteres, visibles solo para empleados, con el nombre del autor, solo para esa clase (no pasan a otras clases de la serie). [ABIERTA] https://support.marianatek.com/en/articles/1987088-how-do-i-add-and-delete-a-note-to-a-class-roster

**Acción asociada.** Ninguna escrita. Es solo el dato. El texto de ayuda no dice qué debe hacer el instructor con "First Reservation" o "Birthday".

**Dónde y cuándo lo ve el profesional.** En el roster de la clase (antes y durante), en la app Biz. Cada reservation tag aparece junto al nombre. La etiqueta "Waiver missing" es accionable dentro del roster: al tocarla se marca firmado o no firmado.

**Priorización con varias banderas.** El studio puede ordenar las etiquetas a mano: Configuration > Tags, arrastrar y soltar; el orden se aplica al roster y al perfil. El artículo no dice si hay un tope de cuántas se muestran. [ABIERTA] http://support.marianatek.com/en/articles/6179907-can-i-prioritize-the-order-of-tags-on-the-roster

**Quién carga y cuándo caduca.**
- Reservation tags: las calcula el sistema desde reservas y perfil.
- "First Reservation": aparece al hacer check-in de la primera clase y "remains until they check in, even after no-shows or cancellations". No se genera para la primera reserva vía ClassPass/Wellhub hasta que el cliente se convierte.
- "First Time to Instructor": no etiqueta a invitados no convertidos.
- "Birthday": cuando la fecha del perfil coincide con hoy (caduca solo a las 24 h).
- Notas: las carga staff; solo el autor puede anclar, editar o borrar.

**Registro de que el profesional actuó.** No documentado. Lo único registrado es el autor de cada nota.

**Quejas o problemas documentados.** No encontré en fuente oficial. El blog de marketing de Mariana Tek promete que una ficha única con "injury notes, physical limitations, goals" permite a un sustituto prepararse (vendor, no verificado como comportamiento de producto). [SNIPPET] https://www.marianatek.com/blog/pilates-studio-crm/

**Evidencia de efecto.** Ninguna publicada.

---

### Caso 2. Arbox (vista de check-in del coach)

**Motivos de agrupación.** Cinco indicadores en la lista de miembros, textuales de la academia de Arbox: [ABIERTA] https://academy.arboxapp.com/lesson/check-in-interface
- Fondo violeta: es un lead, no un cliente.
- La palabra "NEW": el miembro se unió hace menos de 30 días (al pasar el mouse muestra cuándo se unió).
- Ícono de torta: es el cumpleaños del cliente.
- Indicador de deuda: el cliente debe plata; al pasar el mouse o tocar el nombre muestra el total adeudado.
- Ícono de advertencia: el cliente tiene una lesión registrada en su perfil; al pasar o tocar se ve la lesión. **Solo aparece si un administrador activa "Display member injuries on Checkin platform"** (Settings > Preferences).

**Acción asociada.** Ninguna escrita. Es dato puro.

**Dónde y cuándo.** Pantalla de check-in antes de la clase y durante el ingreso. Un coach con permiso "Coach/Trainer" solo ve los eventos que dirige; el "Manager" ve todos.

**Priorización.** No hay regla documentada. Son íconos independientes que se apilan.

**Quién carga y cuándo caduca.** "NEW" caduca solo a los 30 días de alta (regla por tiempo, automática). Cumpleaños: ese día. Lesión: la carga alguien en el perfil, categoría "Injuries"; no se menciona caducidad (NO VERIFICADO si se puede marcar como curada). [ABIERTA] misma URL.

**Registro de que el profesional actuó.** No documentado.

**Problemas documentados.** La propia página advierte: si los clientes se registran solos en una tablet en la entrada, "names and injury details could be exposed to others". Es el único caso donde encontré una advertencia de privacidad por diseño y un interruptor de administrador que apaga el dato de lesión de la vista de check-in. [ABIERTA] misma URL.

**Evidencia de efecto.** Ninguna.

---

### Caso 3. PushPress, "Member Intel" (app de Staff)

Es el caso más cercano a lo que se quiere diseñar: un resumen por persona antes de la clase.

**Motivos de agrupación.** [ABIERTA] https://www.pushpress.com/features/member-intel
- Nuevo ("first weeks"), que regresa ("after two months off", ejemplo del texto), cumpleaños, aniversarios de membresía, hitos (ejemplo: la clase 100), notas de lesión y de coaching, patrón de asistencia por check-ins. Fuentes de datos adicionales: leads y estado de prueba (la página no dice que aparezcan como bandera).
- Un blog del mismo vendedor agrega: "Member Intel flags trial members as new leads". [ABIERTA] https://www.pushpress.com/blog/how-ai-coaching-tools-help-gym-coaches-build-stronger-member-relationships

**Acción asociada.** La página oficial no define acciones formales. El blog describe, con un coach de ejemplo, qué hace con cada caso (texto de marketing, no de manual):
- Nuevo: lo saluda en la entrada, le da un tour y lo presenta a los compañeros antes de la clase.
- Cumpleaños y aniversarios: una torta pequeña y la clase canta.
- Lesión: "Plans modifications beforehand and shows alternative movements during the workout".
- Prueba: pregunta por objetivos durante la clase, pide feedback después y genera entusiasmo para reservar la siguiente.
[ABIERTA] mismo blog.

**Dónde y cuándo.** Dentro del roster de la app de Staff, un resumen que se genera "about an hour before each session". Al lanzarse llegaba por email; las notificaciones push figuran como futuro. Pensado para escanearse "in one to two minutes". [ABIERTA] página de la función.

**Priorización.** "In large classes, it prioritizes members with the most relevant context." Si no hay nada relevante, no muestra resumen. No define el criterio de relevancia. [ABIERTA] página de la función.

**Quién carga y cuándo caduca.** Nadie carga: "pulls from data already in PushPress, such as check-in history, member notes, and profile information". No se declaran umbrales (cuántos días es "nuevo" o "regresa"). El coach puede desactivarlo por clase o para todas. Disponible en planes Pro y Max. Se apoya en que alguien escriba las notas de lesión (la página no dice quién). [ABIERTA]

**Notas del staff (función anterior, marzo 2024).** Un ícono de nota junto al nombre en el listado de clases marca notas creadas en las últimas 4 semanas; las notas de leads y las que tienen recordatorio no son visibles de forma general; "pin" para notas importantes figuraba como "coming soon"; el dueño puede apagar la función. No dice qué roles ven qué. [ABIERTA] https://updates.pushpress.com/en/staff-app-v174-staff-notes

**Registro de que el profesional actuó.** No documentado en Member Intel.

**Quejas.** Una reseña de G2 sugiere confusión sobre qué app necesita el staff para leer notas; no pude verificarlo contra documentación. [SNIPPET] https://www.g2.com/products/PushPress/reviews

**Evidencia de efecto.** Ninguna publicada; es marketing de IA.

---

### Caso 4. Wodify (Coach View, Spotlight/Milestones, Retain, estados de cliente)

Importante: casi todas las páginas de ayuda de Wodify me devolvieron 403. Lo que sigue combina snippets y el teardown previo.

**Motivos de agrupación.**
- **Spotlight / Milestones** (lanzamiento general anunciado 2026-11-13; actualizado 2026-11-23): en el detalle de cada clase, hitos de ayer y hoy y cumpleaños de quienes reservaron o están firmados en esa clase. Tipos de hito: asistencia, "Client For" (días como cliente), racha semanal, "Sessions Coached" para coaches. Solo planes Accelerate y Ultimate. [TEARDOWN] https://help.wodify.com/hc/en-us/articles/44455432932887-Understanding-Milestones
- **Retain** (riesgo de baja): el algoritmo usa asistencia y otros datos para estimar quién podría cancelar; niveles de sensibilidad Highest/Normal/Low que muestran aproximadamente el 30%, 20% y 10% de clientes en riesgo; aparecen con un **anillo rojo en el avatar**. [SNIPPET] https://help.wodify.com/hc/en-us/articles/10064247597847-Understand-Wodify-Retain
- **Estados de cliente:** On-Ramp, Active, Suspended, Inactive. Por defecto, al convertir un lead en cliente se le da el estado On-Ramp. [SNIPPET] https://help.wodify.com/hc/en-us/articles/208738678-Understand-the-Client-Status

**Acción asociada.** Texto literal del consejo oficial para coaches: "Check the class detail Spotlight before class starts so you can give a shout-out to anyone celebrating a milestone or birthday." [TEARDOWN] (misma URL de Milestones). Para Retain, la acción es de oficina, no de clase: el cliente queda marcado "until an employee or coach has reached out to them directly" y hay un reporte diario de quienes reservaron y no fueron, que "should prompt immediate outreach". [SNIPPET] (URL de Retain).

**Dónde y cuándo.** Spotlight: en el panel, en el inicio de la app y en el detalle de clase (antes de la clase). Retain: en People > Retain. El estado On-Ramp dispara recetas de comunicación automática (por ejemplo la serie de bienvenida de 30 días) en un cambio de estado, no según un reloj: el artículo dice que funciona mejor con automatizaciones. [SNIPPET] https://help.wodify.com/hc/en-us/articles/208738678-Understand-the-Client-Status

**Priorización.** No documentada.

**Quién carga y cuándo caduca.**
- Milestones: automático desde sign-ins; "Milestones are only as accurate as your sign-ins" (olvidar el sign-in invalida el hito). Insignia en el avatar el día que se gana y el siguiente; queda en la pestaña Achievements. [TEARDOWN]
- Retain: bandera hasta que un empleado hace contacto directo. [SNIPPET]

**Registro de que el profesional actuó.** **Es el único caso con registro explícito de la acción humana**: "Log Contact: Log a reach out to a client, including the date you contacted them (will update the Last Contacted Date field)" y el tipo de contacto. [SNIPPET] (URL de Retain)

**Privacidad.** Visibilidad de hitos: "Everyone" o "Coaches in Core Only", por grupo de hitos y por gimnasio, no por socio. Si un socio puede ocultar su cumpleaños en Spotlight: NO VERIFICADO. [TEARDOWN]

**Quejas.** La disponibilidad por plan es contradictoria entre fuentes (la ayuda lista muchos planes; un comparador de terceros dice Accelerate y Ultimate). [SNIPPET]

**Evidencia de efecto.** Un blog de terceros cita un "2024 Platform Report" de Wodify con 19% menos de churn; no pude verificar el informe. NO VERIFICADO. [SNIPPET] https://www.wodify.com/retain

---

### Caso 5. Mindbody (sign-in de clases y guía de 30 días)

**Motivos de agrupación.**
- Cumpleaños: "a present icon will appear next to their name on the class sign-in screen" durante la semana del cumpleaños. Dato obtenido del resumen de una página de capacitación de Booker (producto del mismo grupo); no está confirmado que el texto sea de Mindbody mismo. [SNIPPET] https://booker.exceedlms.com/student/path/400127/activity/526953
- Marketing de Mindbody (página en alemán/inglés): se pueden configurar "instant notifications so staff can connect and celebrate first visits, birthdays, redeemable awards, and more". Una sola página localizada, sin pasos de configuración. [SNIPPET] https://www.mindbodyonline.com/de-de/unternehmen/kunden-management
- Check-in app: notifica al staff cuando llegan los socios, y puede avisar al mostrador por fondos insuficientes o necesidad de ayuda. [SNIPPET] https://www.mindbodyonline.com/fr-fr/entreprise/application-class-check-in
- Alertas rojas/amarillas de perfil de Mindbody: no pude confirmarlas en fuente de Mindbody (solo una mención incidental de un producto de terceros). NO VERIFICADO.

**Acción asociada (guía de 30 días, texto oficial de blog de Mindbody).** Día 1: "Have a staff member or instructor greet the client by name, check in after class, and introduce them to someone other than the front desk." Ejemplo literal: "Great first class, Chelsea. You picked up that transition fast." Antes de la visita: confirmar la reserva y dar una bienvenida, "since new clients cancel or no-show more than others" (afirmación sin cita). El resto (días 2 a 30) son mensajes automáticos de venta y seguimiento, no acciones del instructor en clase. [ABIERTA] https://www.mindbodyonline.com/business/education/blog/30-day-playbook-turning-new-clients-longterm-members

**Priorización, quién carga, registro, evidencia.** Sin datos documentados. La guía de 30 días no cita estadísticas.

---

### Caso 6. Otros productos: lo que se pudo confirmar (fichas cortas)

- **Momence.** Insignia de cumpleaños junto al nombre en la lista de inscriptos, solo si la fecha de la clase coincide con el cumpleaños (se configura con un campo personalizado que se pide al comprar); un ajuste muestra cuántas clases asistió cada cliente en el roster; los invitados traídos por un socio muestran "bought by [member name]". No hay bandera nativa de "primera visita" (workaround: etiqueta manual o conteo de visitas). [SNIPPET] https://help.momence.com/en/articles/8770742-prompt-customers-to-enter-their-birthdate-in-checkouts-display-birthday-badges-on-class-sign-up-lists y https://help.momence.com/en/articles/9341640-customer-visit-count-display
- **Glofox / ABC Glofox Pro.** El staff puede ver el perfil antes de acercarse a un socio (membresía, historial de asistencia, bitácora de interacciones) y en la búsqueda ve "how many classes they've attended", presentado como forma de evitar preguntar "Is it your first time?". No documenta una bandera de roster ni etiquetas de lesión en la página abierta. El resumen del buscador menciona "custom tags for injuries, pregnancy, goals" pero no lo pude confirmar. [ABIERTA] https://www.glofox.com/blog/abc-glofox-pro-app-explainer/
- **ABC Trainerize.** Pedido de usuarios (marzo 2026, 2 votos, sin estado): que el roster de clase grupal muestre el total de check-ins de cada asistente y un ícono en el cumpleaños, y que se celebren hitos de clases; el instructor hoy "sees only names and whether each person is signed in". Es evidencia indirecta de que la necesidad existe y no estaba cubierta. [ABIERTA] https://ideas.abcfitness.com/forums/167887-coach-trainer-abc-trainerize/suggestions/51146557-group-class-attendee-info
- **Trainerize (coaching 1 a 1).** Dos pedidos de usuarios: marcar "at risk" automáticamente con intervenciones sugeridas, y un reporte matutino de sesiones perdidas; sugiere que no estaban construidos. [SNIPPET] https://ideas.abcfitness.com/forums/167887-coach-trainer-abc-trainerize/suggestions/48126740-get-notified-when-a-client-misses-a-workout
- **Zen Planner, TeamUp, Xplor:** no encontré documentación de ayuda que describa íconos de roster o alertas médicas. NO ENCONTRADO. (La página de Zen Planner que abrí es un listado de blog sin contenido útil.)

---

### Caso 7. CoachRx, panel "Needs Attention" (coaching 1 a 1, ejemplo de reglas numéricas)

**Motivos de agrupación (textuales).** "Exercise Due", "Lifestyle Due", "Consults Due"; clientes que "have missed two or more workouts in a row"; clientes con compliance de ejercicio o estilo de vida **menor al 50%**; filtro "All". [ABIERTA] https://intercom.help/coachrx/en/articles/10047306-navigating-your-coachrx-dashboard

**Acción asociada.** "Identifies clients requiring immediate action"; al tocar un cliente el coach actúa desde ahí. Un FAQ sugiere un orden de prioridad: primero problemas de compliance, después consultas vencidas, después entrenamientos perdidos.

**Cómo se ve.** Lista filtrada por categoría; "Red indicators mark urgent items, which should be handled first".

**Registro de que actuó.** Sección "Touchpoints": porcentaje de cumplimiento de un objetivo de comunicación, quiénes fueron contactados y a quiénes les falta. Se puede desactivar. Más un listado "My Tasks" con tareas manuales y automáticas (alertas de pago vencido, onboarding).

**Carga y caducidad.** Automático desde cumplimiento; no se documenta el tiempo de ventana de "in a row".

**Evidencia.** Ninguna.

---

### Caso 8. Cadenas con protocolo escrito para el coach

**Orangetheory.**
- Texto oficial del FAQ de EE. UU.: primera clase, "arrive 15 minutes before your first class" (otra fuente consultada decía 30; el FAQ abierto dice 15, igual que lo ya anotado en el teardown, así que el "30 minutos" que se ve en notas de prensa no se confirma). El equipo "get set up with our heart-rate monitoring system", da "a quick preview of what to expect", "introduce you to your coach", y hay un formulario de ingreso por email antes de llegar. [ABIERTA] https://www.orangetheory.com/en-us/faq
- Lesiones: "Our coaches are trained to provide options for each exercise on the floor"; para restricciones de miembros inferiores hay una alternativa de bici/strider en lugar de cinta; embarazo: pedir autorización médica; la clase gratis puede exigir "satisfactory completion of pre-exercise screening". El FAQ no describe un protocolo formal más amplio.
- Conducta: "everyone is free and encouraged to go at their own pace"; "the coach leads the workout to prevent you from over or under training" (el coach mira los datos de pantalla; el propio sitio dice que "no one is paying attention to your stats (except for your coach)" según el teardown [TEARDOWN]).
- No encontré el manual interno del coach de OTF ni una vista del coach con historial/hitos/cumpleaños (NO VERIFICADO, coincide con el teardown).

**F45.** Texto oficial: para primerizos, llegar "10 minutes beforehand to meet your certified personal trainer. We'll check you in, get you sorted, and walk you through what to expect during your first class." [SNIPPET] https://f45training.com/wall/new-to-f45 . Que el entrenador pregunta por lesiones o ejercicios a evitar es el relato de una reseñadora, no un protocolo publicado. [SNIPPET] https://popsugar.com.au/?p=938995

**Les Mills (guía oficial a instructores, "6 ways to retain new members").** [ABIERTA] https://www.lesmills.com/us/articles/6-ways-to-retain-new-members
- "Don't ask who is new": guionar una intro que asuma que siempre hay nuevos (describir el entrenamiento, el equipo, dar la bienvenida). Es lo contrario a marcar al nuevo.
- Autonomía: dejar que el nuevo elija duración e intensidad, empezar despacio, "two sessions a week as a starting point, with three as a bonus".
- Entrenar claro, sobre todo la "Layer 1" (cues básicos de ejecución); posponer capas 2 y 3.
- Zona sin juicio; aprender nombres y hablar a todos; celebrar logros inmediatos en el enfriamiento (ánimo, sueño, estrés) y no la estética.
- Cifras que cita sin fuente propia: "42% of new members quit exercising within 30 days"; "50% of new members with little to no exercise experience are at the highest risk". La cifra "57.5% ... leave due to low added value, bad guidance, and induction" la atribuye a Armitage (2005), Health Psychology 24(3):235-245. **Sospecho que esa atribución es incorrecta** (el trabajo de Armitage de 2005 en esa revista trata de predecir mantenimiento de actividad con la teoría de la conducta planificada); no pude abrirlo. NO VERIFICADO; no usar la cifra.
- Otra fuente (artículo de tercero que cita a un instructor de Les Mills): el nuevo suele no decirle al instructor que es nuevo, y copia al más experimentado de la sala. [SNIPPET]

**CrossFit (guía oficial para coaches del on-ramp).** Introducir la metodología, "Familiarize people with gym culture, logistics, and equipment", "Establish the importance of proper movement mechanics before athletes strive for intensity", formato 1 a 1, "SOP". Tres sesiones: día 1 movimientos básicos y logística; día 2 peso muerto y modificaciones de gimnásticos; día 3 sentadilla frontal, progresiones de dominadas y seguridad con la barra. **El artículo no trata lesiones ni screening.** [ABIERTA] https://www.crossfit.com/pro-coach/coaching-tips-crossfit-onramp . Otras guías de afiliados (cohortes de 2 semanas y 6 sesiones; entrevista previa con historial y lesiones) son de dueños de boxes, no de CrossFit: [SNIPPET] https://zenplanner.com/?p=33757

**Barry's.** Solo hay una página de consejos para primerizos (reservar una clase de fuerza sin cinta, pedir ayuda al vecino, ir con un amigo) y una nota de la instructora jefe sobre la cinta. No encontré un protocolo escrito del instructor para primerizos o lesionados. NO ENCONTRADO. [SNIPPET] https://barrys.com/?p=7014

**Peloton (hitos).** Texto oficial: los instructores en vivo dan shoutouts por hitos; "They might call out your Leaderboard name and congratulate you on hitting a milestone total of classes". **Peloton no publica cómo se elige a quién nombrar** ni cómo se avisa al instructor; el resto (más chance en cumpleaños, nombre fácil de pronunciar, mucha competencia) es de guías de la comunidad. Los shoutouts no ocurren en clases on demand. [SNIPPET] https://www.onepeloton.com/blog/milestones

---

### Caso 9. Salud: pre-ejercicio, banderas rojas y amarillas, estratificación

**PAR-Q+ y ACSM (cribado previo a la actividad).**
- PAR-Q+: un "sí" en las preguntas generales lleva a las páginas 2 y 3 de seguimiento; si hay un "sí" en el seguimiento, la persona va a un profesional del ejercicio calificado o al ePARmed-X+ y de ahí a un plan supervisado o a derivación médica. [SNIPPET] https://www.healthlinkbc.ca/living-well/physical-activity/general-information-and-tools/tools-and-resources/par-q-and-eparmed-x
- ACSM 2015 (Riebe et al., Med Sci Sports Exerc 47(11):2473-2479): el algoritmo usa tres entradas (actividad actual, síntomas o enfermedad cardiovascular/metabólica/renal, intensidad deseada). Se consideró que el esquema anterior generaba "excessive physician referrals, possibly creating a barrier". Un análisis posterior con NHANES (Whitfield) estimó que, con el algoritmo nuevo, el 54,2% de los adultos serían derivados antes de empezar cualquier ejercicio y el 2,6% solo antes del vigoroso. [SNIPPET] https://digitalcommons.uri.edu/kinesiology_facpubs/180
- Lectura para el diseño: el cribado clínico estratifica por **riesgo y por intensidad prevista**, y su costo conocido es el exceso de derivaciones (barrera de entrada).

**Banderas rojas y amarillas en kinesiología.**
- Rojas: indicadores de posible patología grave; acción: derivación médica urgente. Amarillas: factores psicosociales (creencias, catastrofización); acción: considerar al estancarse el progreso, con escalado a pares o a un colega senior. [SNIPPET] https://physio-pedia.com/The_Flag_System y https://www.rightdecisions.scot.nhs.uk/ggc-msk-index/tmd/progression-and-escalation
- Problema documentado: las guías "are not consistent about which red flags should be considered" (JOSPT 2020) y hay falta de consenso de definiciones (revisión de 2025). [SNIPPET] https://www.mdpi.com/1648-9144/61/6/1002
- Un estudio de viñetas encontró que el 52,7% de los kinesiólogos derivó los casos de bandera roja al médico sin tratar. [SNIPPET] (mismo grupo de resultados).

**STarT Back (estratificación con tratamiento emparejado).** Ensayo aleatorizado (Hill et al., Lancet 2011;378:1560-71): una herramienta corta (puntaje 0-9) separa riesgo bajo, medio y alto, y a cada grupo se le asigna un camino distinto: bajo = una sesión de consejo y folleto; alto = fisioterapia con enfoque psicológico. Resultado resumido por fuentes secundarias: el cuidado estratificado fue mejor en los grupos medio y alto y no peor en el bajo; no pude ver tamaños de efecto. [SNIPPET] https://pubmed.ncbi.nlm.nih.gov/21963002/ (PubMed no abrió). Es el ejemplo mejor documentado de "el puntaje se traduce en una acción distinta por grupo".

---

### Caso 10. Monitoreo de atletas: del puntaje a la bandera y la acción

**AthleteMonitoring (plataforma de monitoreo).** Regla de cálculo textual: cada métrica recibe alerta alta (roja) = 2 puntos, media (amarilla) = 1, baja/sin alerta (verde) = 0; el riesgo del atleta = puntos / máximo posible, en porcentaje; color general: verde bajo 60%, amarillo sobre 60%, rojo sobre 80%. Cuestionario de bienestar: amarillo >60% y rojo >80% del promedio de categorías; campos personalizados: z-score sobre 4 semanas con amarillo a ≤-1/≥1 y rojo a ≤-2/≥2. Ratio carga aguda:crónica con zona óptima 0,8 a 1,5. **El artículo no especifica acciones para el entrenador**; dice que las recomendaciones son configurables. [ABIERTA] https://support.en.athletemonitoring.com/support/solutions/articles/13000119545

**Panel de equipo y tablero de "preparación".** El panel sombrea cada atleta por nivel de riesgo y su página afirma que alerta al entrenador cuando un atleta no está listo para una sesión dura. Kitman Labs describe "automated alerts, red flags" y una vista de "priority athletes" (marketing). [SNIPPET] https://www.kitmanlabs.com/athlete-monitoring-systems/ La nota práctica de la NSCA ("Building a Readiness Dashboard") no pude abrirla (403). NO VERIFICADO su contenido.

**Cuestionarios de bienestar (Hooper y similares).**
- Un artículo práctico de SimpliFaster describe un semáforo: entre 1 y 2 desvíos estándar bajo la media = naranja; más de 2 = rojo. Sin acción por nivel. Un artículo de revisión dice que ningún estudio evaluó la confiabilidad del bienestar percibido con z-scores individualizados. Los umbrales de rojo no están validados. [SNIPPET] https://simplifaster.com/?p=34757 y https://pmc.ncbi.nlm.nih.gov/articles/PMC7534939
- Saw, Main y Gastin (2016, BJSM 50:281-291; 56 estudios): las medidas subjetivas autorreportadas siguieron las cargas agudas y crónicas con más sensibilidad y consistencia que las objetivas; el bienestar subjetivo cae tras una subida aguda de carga y mejora tras una baja. [SNIPPET] https://bjsm.bmj.com/content/50/5/281.short
- Honestidad y cumplimiento: McCall et al. 2023 (Sports Medicine, 11 atletas de élite): la honestidad depende de las emociones y del trato del staff, y la literatura sobre mentira "is limited in its empirical justification"; Saw 2015: la mitad de 8 atletas dijo haber ocultado la verdad por miedo a castigo por no completarlo; Coventry 2023 (13 atletas, título "I lied a little bit"): reportar es una carga, algunos reportaron datos falsos para evitar que se cuestione su rendimiento. [SNIPPET] https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10115681/ y https://researchonline.nd.edu.au/physiotherapy_article/235
- Cumplimiento: atletas de equipo con apoyo del entrenador ≈ 84% ± 21; individuales autodirigidos 28% ± 40 y 8% ± 18 de equipo autodirigido (Saw 2015, JSSM 14:732-739). [SNIPPET] https://www.jssm.org/jssm-14-732.xml-abst

**Lectura para el diseño.** El "registro diario de cómo se siente" que ya existe depende de que el alumno lo llene con honestidad; la literatura sugiere que se contesta mejor cuando el staff muestra compasión y no usa la respuesta para castigar o cuestionar. No hay evidencia de que actuar sobre la bandera de bienestar mejore resultados (no la encontré).

---

### Caso 11. Coaching digital y bienestar (segmentación para que intervenga un humano)

Es el hueco más grande de la investigación.
- **Noom:** páginas de ayuda indican que no todos los planes incluyen coach 1 a 1 y que, cuando lo hay, "you can expect to hear from them once a week". Un análisis de Sacra (secundario) dice que cada coach lleva 300 a 400 usuarios, con el humano interviniendo para motivación y escalamiento. Un estudio JMIR de 2021 (N=11.252) relaciona engagement (artículos leídos, comidas registradas, mensajes al coach) con pérdida de peso; **no** es un estudio de segmentación de riesgo. Una nota periodística documenta un protocolo de escalamiento de casos sensibles (los coaches solo derivaban a una línea de crisis). [SNIPPET] https://mhealth.jmir.org/2021/11/e30622 y https://sacra.com/chat/h/db4bbc11-c0f1-4962-89a2-847a29dfe9d5/
- **Hinge Health / Sword:** un comparador (Physitrack, de un vendedor de software) dice que Hinge combina actividad de ejercicio, puntajes de dolor y reclamos para marcar a quién darle más apoyo, y que Sword "surfaces changes that may warrant outreach" con el clínico decidiendo. No encontré documentación oficial ni estudio de intervención. NO VERIFICADO. [SNIPPET] https://www.physitrack.com/insights/hinge-health-vs-sword-health
- **WHOOP:** no encontré documentación de segmentación para coach humano. NO ENCONTRADO.

---

### Caso 12. Hospitalidad como método de referencia

**Resy OS (documentación oficial, abierta).** https://helpdesk.resy.com/en_us/how-to-add-visit-notes-and-guest-notes-in-resyos-BkmZfvmI_.md
- Dos tipos de nota con distinta vida: **visit notes** viven "on a particular reservation only" (cumpleaños, aniversarios, mesa, torta); **guest notes** "stay on a guest's profile indefinitely" (regulares, alergia a las nueces, amigo de la casa).
- Alcance: las de comida y bebida se comparten con todo el grupo de locales por defecto; las de hospitalidad solo dentro del local; se puede cambiar por categoría.
- Priorización: las notas de alta prioridad se pueden anclar y aparecen primero. Cada nota exige "Added by" (nombre o iniciales).
- Un gerente de un grupo describe una reunión previa al servicio donde se revisan las notas de cada huésped. [SNIPPET] https://blog.resy.com/for-restaurants/how-one-of-new-yorks-hottest-restaurant-groups-builds-a-loyal-fan-base/ El perfil muestra la cantidad de visitas. La afirmación de que las etiquetas de alergia se ordenan primero no la pude confirmar (la página de tags no abrió). NO VERIFICADO.

**SevenRooms.** Etiquetas automáticas por reglas (más de 75 condiciones combinables con y/o): frecuencia de visitas, umbrales de gasto, no-shows frecuentes, "big tipper", feedback. Acciones sugeridas en el texto: gran gasto = "recognize ... on arrival"; no-shows = "work to change the pattern"; feedback = agradecer lo positivo y dar seguimiento a lo negativo. No documenta dónde las ve el personal ni límites ni prioridad. [ABIERTA] https://sevenrooms.com/en/blog/how-to-elevate-your-hospitality-and-drive-repeat-revenue-with-auto-tags/

**OpenTable.** Las páginas de marketing y notas describen etiquetas de perfil (cumpleaños, pedido de reservado, alergia, VIP) y notas visibles para el staff; una nota afirma que las etiquetas generadas con IA pueden ser inexactas. No encontré el artículo de ayuda con los íconos del host stand. [SNIPPET] https://www.opentable.com/restaurant-solutions/?p=117140 y https://www.foxnews.com/tech/how-restaurant-reservation-platform-opentable-tracks-customer-dining-habits.print

**Ritz-Carlton (estándares).** Los "Three Steps of Service" textuales: 1) saludo cálido y sincero, usando el nombre del huésped; 2) "I am always responsive to the expressed and unexpressed wishes and needs of our guests"; 3) "I am empowered to create unique, memorable and personal experiences". [SNIPPET] https://ritzcarltonleadershipcenter.com/about-us/about-us-foundations-of-our-brand/ . Un caso de IMD describe "Mystique" como sistema de conocimiento que reúne preferencias de huéspedes y las pone a disposición del personal. Que las preferencias se comuniquen en el "daily lineup" es **inferencia mía**: ninguna fuente lo dice explícitamente. [SNIPPET] https://www.imd.org/?p=110600

**Lectura para el diseño.** La hospitalidad separa lo que dura (preferencia/condición: se guarda en el perfil) de lo que es del día (ocasión: vive en la reserva y se va con ella). Es el mismo cruce que necesitás entre "lesión" y "cumpleaños hoy".

---

### Caso 13. Retención en gimnasios y la interacción del staff

Todo viene de Paul Bedford (consultor, ex Retention Guru; no encontré "The Retention People"). **Son artículos de prensa del sector y diapositivas, no papers revisados por pares.**
- Health Club Management 2019: "both reception and fitness staff speaking to members reduces cancellations by 44 per cent"; "simply speaking to a member once a month increases the chance of them staying by 20 per cent"; las interacciones deben ser en visitas distintas ("three interactions in one visit won't cut it!"); hablarle en cuatro visitas separadas al mes se asocia con 80% más de chance de quedarse. El artículo no da muestra, años ni método. [ABIERTA] https://www.healthclubmanagement.co.uk/health-club-management-features/Reaching-capacity/33439
- Diapositivas IHRSA 2009, "A randomised controlled trial of the effects of interactions on membership retention": brazo con 60 min de inducción más 60 min de apoyo vs 60 min de inducción sola; abandono de 24,3 vs 77,6 cada 1.000 por mes. No informa tamaño de muestra, aleatorización ni seguimiento; el eje mezcla £ y $; no hay publicación revisada por pares encontrada. [ABIERTA] https://www.slideshare.net/slideshow/keeping-health-club-members-dr-paul-bedford-ihrsa-2009-7364610/7364610
- En la misma presentación, comparación **no aleatorizada**: entre quienes hicieron al menos una visita, sin interacciones 123,5 bajas por 1.000 al mes y 4,9 meses de permanencia mediana; con al menos una, 39,9 y 14,5 meses. Esto está expuesto al sesgo evidente de que se le habla más a quien viene más.
- Las cifras de 20% / 50% / 80% (1, 2-3, 4+ interacciones asociadas a visitar el mes siguiente) figuran en las diapositivas sin claridad de si salen del ensayo. [ABIERTA] misma URL.
- Estudio revisado por pares: un análisis secundario de 1.726 socios nuevos en 12 meses (Univ. de Sheffield, Psychology of Sport and Exercise 2020) concluye que la frecuencia y estabilidad de la asistencia en el primer trimestre pueden ser importantes para sostener la asistencia después. No pude abrir el PDF para citar cifras. [SNIPPET] https://eprints.whiterose.ac.uk/164212/10/1-s2.0-S146902922030279X-main.pdf
- La afirmación de Bedford y Hillsdon (2017) de que quien tarda más de dos semanas en hacer la primera visita tiene menos chance de sostener una frecuencia suficiente está en un snippet de prensa. [SNIPPET] https://www.healthclubmanagement.co.uk/health-club-management-features/Retention-It-all-adds-up/30296
- Dato que sí es de **hábito** y no de interacción: un estudio de 111 socios nuevos (J Behav Med 2015) asocia 4 sesiones por semana durante 6 semanas con la formación del hábito; llegué a él por un blog de PureGym, no por el paper. [SNIPPET] https://www.puregym.com/us/blog/how-to-start-going-to-the-gym-and-actually-stick-with-it

**Separación dato vs. marketing.** Dato razonablemente sólido: la asistencia temprana predice la posterior (Sheffield). Dato débil/observacional: efecto de "hablar con el socio". Marketing: cifras de reducción de bajas atribuidas a software (Wodify 19%).

---

### Caso 14. Volver después de una ausencia (grupo 4)

No encontré ningún producto que dé al profesor una instrucción escrita para "vuelve después de una ausencia" más allá de la bandera de PushPress ("returning after two months off"). Lo que hay es guía profesional:
- ACE (2024): "Taking more than a few weeks off creates a detraining effect"; tratar a los clientes que vuelven de pausas largas **como si fueran nuevos**; preguntar primero el motivo ("why"), chequear si hubo lesión o enfermedad (extensión, curación, indicaciones del médico o kinesiólogo), reevaluar desde cero con screens de movimiento, bajar la intensidad como variable principal y reducir duración y frecuencia "perhaps by 10-25%"; decirle que "it's not a failure". El propio artículo avisa: hay "scant research" sobre la mejor forma de reintegrar, así que es consejo de expertos. [ABIERTA] https://acefitness.org/continuing-education/certified/september-2024/8712/how-to-overcome-the-reversibility-principle-and-help-your-clients-get-back-on-track
- Regla práctica de "empezar con la mitad" aparece en blogs de terceros, sin base en guía formal. [SNIPPET]
- Umbral de ausencia: ninguna fuente fija un número de semanas para considerar "regreso". PushPress no lo declara. NO ENCONTRADO.

### Caso 15. Sesión de prueba / intro (grupo 1)

- PushPress (blog de su propio staff): "Watch beginners closely in trial classes. If someone struggles with basic movements or feels lost in a fast pace, adjust your support"; hablar de objetivos, historial y miedos en un "No Sweat Intro" (consulta sin ejercicio); reservar la visita con anticipación para prepararse; seguimiento por mensaje. [ABIERTA] https://www.pushpress.com/blog/the-power-of-a-new-gym-members-first-day
- Consultores de boxes: la parte activa "shouldn't be too long or too challenging. It should offer enough to show value but leave the prospect wanting more"; ejercicios elegidos según los objetivos del prospecto; entre calentamiento y enfriamiento. Fuentes comerciales (Two-Brain Business y blogs de software), con claims de conversión sin verificar; hay también una postura contraria ("kill the free trial class"). [SNIPPET] https://twobrainbusiness.com/coach-sales-framework/
- No encontré evidencia de que dar "ejercicios específicos para que muestre su fuerza" a un prospecto (idea de tu grupo 1) mejore conversión ni retención. NO ENCONTRADO. Lo más cercano es la tendencia a personalizar la parte activa según el objetivo.

---

## 2. Riesgos y evidencia transversal

### 2.1 Fatiga de alertas

- Revisiones clínicas de alertas de apoyo a la decisión: tasas de anulación altas. Poly et al. 2020 (JMIR Med Inform, 23 estudios): promedios entre 46,2% y 96,2%. Un metaanálisis en preprint de 2025 (O'Sullivan, 44 estudios, interacciones medicamentosas): 79,8% (IC95% 73,0 a 86,7), con anulaciones inapropiadas entre 3,2% y más de 90% (sin revisión por pares). [SNIPPET] https://medinform.jmir.org/2020/7/e15653/ y https://preprints.jmir.org/preprint/88578
- Una revisión (Hussain 2019, JAMIA) concluye que la medida más prometedora fue **adaptar las alertas al rol** (mostrar a cada profesional solo lo suyo). Una revisión de revisiones (2026) señala que "alert fatigue" está mal definida y medida de forma inconsistente. [SNIPPET] https://www.metrohealth.org/globalassets/metrohealth-documents/population-health-research-institute/ray-wilson-et-al-2026-alert-fatigue-systematic-review.pdf
- Alarmas de dispositivos: la Joint Commission (Sentinel Event Alert 50, 2013) estima que entre 85% y 99% de las alarmas no requiere intervención clínica. Cifra tomada de prensa que la cita, no del documento. [SNIPPET] https://healthexec.com/topics/patient-care/digital-transformation/joint-commission-issues-alert-medical-device-alarms
- **Lo que no hay:** estudios de fatiga de alertas en gimnasios o clases. El paralelo es una inferencia.

### 2.2 Cuántas banderas tolera un profesional

- Memoria de trabajo: Cowan (2010, Curr Dir Psychol Sci 19(1):51-57) pone el límite en unos 3 a 5 ítems a la vez ("~3-5 items"). Es un límite cognitivo general, no un estudio de roster. [SNIPPET] https://pmc.ncbi.nlm.nih.gov/articles/PMC2864034
- Evidencia directa de cuántas banderas por persona o por pantalla tolera un instructor: **no encontré**. Los productos tampoco publican un tope.
- Lo que sí muestran los productos: PushPress muestra un resumen que prioriza a los de más contexto en clases grandes; Mariana Tek deja ordenar a mano; Resy ancla notas.

### 2.3 Etiquetas que estigmatizan o sesgan

- Expectativas del entrenador: Horn y Lox (capítulo sobre profecía autocumplida en deporte): las expectativas del coach sobre la capacidad de un atleta pueden condicionar el rendimiento; los efectos promedio son pequeños con mucha variabilidad entre coaches. Sinclair y Vealey (1989): los atletas de alta expectativa recibieron más feedback específico y evaluativo y menos prescriptivo que los de baja. El efecto "Golem" (expectativa baja que reduce el rendimiento) tiene pocos estudios en deporte. [SNIPPET] https://library.stlawu.edu/system/files/2020-08/horn_self%20fulfilling%20prophesy.pdf y https://coachsci.sdsu.edu/csa/vol14/sinclair.htm
- Implicación para la lista: una etiqueta "nuevo" o "lesionado" visible para el profe puede cambiar cómo lo trata. Les Mills opta por no preguntar quién es nuevo y hablar siempre para los nuevos. Es una alternativa de diseño ya usada por una cadena. [ABIERTA] URL de Les Mills del caso 8.
- Para el estigma de una etiqueta "con registro negativo" (grupo 3): no encontré estudio específico. NO ENCONTRADO.

### 2.4 Privacidad de datos de salud (RGPD, relevante por la sede en España)

Hechos de fuente primaria o casi:
- Art. 9(1) RGPD: se prohíbe tratar, entre otros, "data concerning health". Art. 9(2)(a): una excepción es el consentimiento explícito "for one or more specified purposes". Art. 9(4): los Estados miembros pueden mantener o introducir condiciones adicionales, incluidas limitaciones, para datos de salud. [ABIERTA] https://gdpr-text.com/en/read/article-9/
- Considerando 35: los datos de salud incluyen "all data pertaining to the health status of a data subject", incluidos riesgos y enfermedades, sin importar el origen. [ABIERTA] https://gdpr-text.com/en/read/recital-35/ La interpretación amplia está respaldada por el Grupo del Artículo 29 (carta de 2015): tres categorías (datos médicos, datos crudos de sensores, datos de los que se pueden sacar conclusiones de salud, sean exactas o no). [ABIERTA] https://www.hunton.com/privacy-and-cybersecurity-law-blog/article-29-working-party-clarifies-scope-health-data-processed-lifestyle-wellbeing-apps
- No hay equivalente en el Art. 9 de la base "contrato" del Art. 6: el consentimiento explícito es el camino habitual para un gimnasio. [SNIPPET] https://www.thomashelbing.com/en/wissen/dsgvo-hub/begriffe-und-definitionen/1.2.15-gesundheitsdaten
- AEPD: multa de 10.000 euros a un gimnasio por exigir datos de salud para reservar actividades y entrar a las instalaciones; la agencia lo consideró innecesario y desproporcionado, y la empresa admitió "no se dispone de opción B". El artículo es de prensa jurídica (31/07/2023); no da número de resolución. [ABIERTA] https://www.economistjurist.es/actualidad-juridica/sancion-de-10-000-euros-por-obligar-a-ceder-datos-de-salud-para-acceder-al-gimnasio/
- Un blog jurídico trata el PAR-Q, el registro de lesiones y las restricciones médicas como datos de salud y sugiere limitar el acceso de las lesiones al entrenador; es comentario, no resolución de la AEPD. [SNIPPET] https://www.legiscope.com/blog/rgpd-gimnasios-centros-deportivos.html

Inferencias mías, no de fuente (marcar al diseñar):
- El "registro diario de cómo se siente el alumno" probablemente cae en "salud" bajo la lectura amplia (estado de salud mental incluido). NO VERIFICADO por la AEPD para este caso concreto.
- No encontré guía de la AEPD o del CEPD sobre qué entrenador puede ver qué dato en un gimnasio. NO ENCONTRADO. Tampoco verifiqué la LOPDGDD española ni jurisprudencia del TJUE.

Qué hacen los productos:
- Arbox: la lesión en el check-in está **apagada por defecto** y la enciende un administrador; advierte del riesgo en tablets compartidas. [ABIERTA]
- Mariana Tek: notas "only visible to your studio employees", sin ajustes más finos de visibilidad (no por rol ni por nota); solo el autor edita. [ABIERTA]
- Wodify: visibilidad de hitos a nivel de grupo ("Everyone" / "Coaches in Core Only"). [TEARDOWN]
- Resy: alcance por categoría (local o grupo) y autoría obligatoria. [ABIERTA]
- Ninguno de los que abrí documenta consentimiento explícito por tipo de dato ni quién-ve-qué por rol para datos de salud. NO ENCONTRADO.

---

## 3. Tabla consolidada de motivos de agrupación

"Casos" cuenta de los 15 casos/fichas de arriba (no son fuentes independientes; varios son del mismo vendedor). Acción típica = lo que la fuente asocia, si lo dice.

| Motivo | En cuántos casos | Acción típica asociada | Dato del que sale | Cuándo caduca |
|---|---|---|---|---|
| Primera visita / clase nueva | 8 (Mariana Tek, Arbox "NEW", PushPress, Mindbody guía, OTF, F45, Les Mills, Glofox, Momence parcial) | Saludar por nombre, presentar a alguien, explicar mecánica, chequear al final (Mindbody, PushPress, OTF, F45). Les Mills: no marcarlo, hablar para todos | Reservas/check-in; en Mariana Tek queda hasta el check-in | Mariana Tek: tras el check-in; Arbox: 30 días; PushPress: no declarado |
| Nuevo en las primeras semanas | 5 (Arbox <30 días, PushPress "first weeks", Wodify On-Ramp, Les Mills, Mindbody 30 días) | Coaching claro de lo básico, bajar la exigencia, dos sesiones por semana (Les Mills) | Fecha de alta; estado manual o automático | Arbox 30 días; Wodify por cambio de estado; Mindbody 30 días como ventana de comunicación |
| Prueba / lead | 3 (Arbox lead en violeta, PushPress trial, Mariana Tek "unconverted guests" no se etiquetan) | Observar si se pierde, preguntar objetivos, seguimiento posterior (PushPress) | Estado de lead en el CRM | Al convertirse |
| Cumpleaños | 6 (Mariana Tek, Arbox, PushPress, Mindbody, Momence, Wodify Spotlight) | Shout-out, torta, canción (PushPress, Wodify) | Fecha de nacimiento del perfil | Mariana Tek y Momence: el mismo día; Mindbody: la semana; Arbox: el día |
| Hito de asistencia / aniversario | 4 (Wodify, PushPress, Peloton, pedido Trainerize) | Shout-out (Wodify, Peloton) | Conteo de sign-ins | Wodify: ayer/hoy en Spotlight; insignia 2 días |
| Lesión / limitación | 6 (Arbox, PushPress, Mariana Tek notas ancladas, Glofox marketing, OTF, hospitalidad por analogía: alergia) | Planear modificaciones antes y mostrar alternativas (PushPress, OTF: "options for each exercise") | Perfil / nota del staff | Arbox y Mariana Tek: sin caducidad documentada; PushPress: ícono de nota 4 semanas |
| Nota libre del staff para la clase | 3 (Mariana Tek 140 caracteres, PushPress, Resy visit notes) | Informar al siguiente profe | Quien la escribe | Mariana Tek: solo esa clase; Resy: muere con la reserva; PushPress: ícono 4 semanas |
| Vuelve tras ausencia | 2 (PushPress "returning", ACE) | Tratarlo como nuevo, bajar intensidad 10 a 25%, preguntar el motivo (ACE) | Historial de check-ins | Sin umbral publicado |
| Riesgo de baja / baja asistencia | 4 (Wodify Retain, CoachRx, SevenRooms re-engagement, Trainerize pedido) | Contacto fuera de clase; registrarlo (Wodify) | Modelo de asistencia o reglas (2 faltas seguidas; <50% cumplimiento en CoachRx) | Wodify: hasta que alguien contacte; CoachRx: según cumplimiento |
| Deuda / saldo | 2 (Arbox, Mindbody check-in app) | Aviso al mostrador | Sistema de cobros | Hasta saldar |
| Falta de requisito (waiver) | 1 (Mariana Tek) | Resolver en el roster | Documento firmado | Al firmar |
| Canal / origen (ClassPass, Wellhub) | 2 (Mariana Tek, Wodify kiosk según teardown) | Reconocer que es un invitado | Reserva | Al convertirse |
| Preferencia / ocasión especial | 3 (Resy, SevenRooms, OpenTable) | Personalizar la visita | Notas de perfil / de reserva | Visit notes: con la reserva; guest notes: indefinida |
| Bienestar diario bajo (semáforo) | 2 (AthleteMonitoring, cuestionarios tipo Hooper) | Ajustar la carga; la fuente no la especifica | Cuestionario del atleta | Z-score de 4 semanas; el puntaje se recalcula por día |
| Estado de salud con riesgo estratificado | 2 (PAR-Q+/ACSM, STarT Back) | Derivar al médico o a un profesional calificado; camino de cuidado distinto por grupo | Cuestionario inicial | Reevaluación según el protocolo |

---

## 4. Patrones de presentación que se repiten

1. **Íconos pequeños junto al nombre, con el detalle al tocar o pasar el mouse.** Arbox (torta, advertencia, deuda), Mindbody (regalo, vía snippet), Momence (insignia), Mariana Tek (etiquetas junto al nombre; indicador de nota). Detalle bajo demanda, no a la vista.
2. **Cuántas a la vez.** Ningún producto documenta un tope. Arbox define 5 indicadores distintos; Mariana Tek tiene al menos 6 tipos automáticos. Solo PushPress dice explícitamente que prioriza en clases grandes.
3. **Orden.** Manual y configurable (Mariana Tek, arrastrar y soltar); por anclaje (Mariana Tek notas, Resy); por riesgo ordenable con color (AthleteMonitoring, CoachRx). No hay una jerarquía "oficial" entre lesión, nuevo y cumpleaños en ninguna fuente.
4. **Color.** Solo documentado donde hay riesgo numérico: rojo/amarillo/verde (AthleteMonitoring, con puntos 2/1/0 y cortes en 60% y 80%), anillo rojo (Wodify Retain), indicadores rojos para lo urgente (CoachRx), fondo violeta para lead (Arbox). Lo positivo (cumpleaños, hito) va por ícono, no por color.
5. **Texto de acción.** Casi nunca viene en la pantalla. Cuando existe, es un texto en un blog o manual aparte ("Check the class detail Spotlight before class...", "plans modifications beforehand..."). Los números llegan como dato ("NEW", "100th class"). PushPress es el único que genera un resumen escrito.
6. **Momento de lectura.** Previo a la clase en casi todos (Wodify, PushPress "about an hour before", Resy "pre-service meeting"). Durante la clase, solo lo mínimo (Mariana Tek waiver en el roster; Arbox hover). Después: solo en Wodify (registro de contacto) y CoachRx (Touchpoints).
7. **Datos del día vs. datos que persisten.** Resy lo hace explícito (visit note vs guest note). Mariana Tek también (nota de roster por clase vs nota de perfil). Es un patrón que vale replicar.
8. **Datos sensibles: apagados por defecto o a nivel de administrador.** Arbox (interruptor de administrador para lesiones). Wodify (visibilidad por grupo).
9. **Registro de la acción.** Solo Wodify (Log Contact, Last Contacted) y CoachRx (Touchpoints). En los productos de roster en clase no hay "listo, lo hice".

---

## 5. Lo que busqué y NO encontré

- Una **acción sugerida escrita en la propia pantalla** junto a la bandera, en cualquier software de clases. Lo más parecido: PushPress (resumen generado, sin acciones formales) y Wodify (consejo de ayuda aparte).
- **Reglas explícitas de prioridad** cuando una persona cae en varios grupos. Ningún producto las publica.
- **Un tope de banderas por persona o por clase** en producto o en estudios de gimnasio.
- **Umbral de ausencia** que defina "vuelve" (días o semanas), en cualquier producto.
- **Mindbody:** alertas de perfil (rojas/amarillas) en el roster; el ícono de cumpleaños se apoya en una página de capacitación de Booker vista solo por snippet. Páginas de ayuda de Mindbody no accesibles.
- **Zen Planner, TeamUp, Xplor, Barry's, Trainerize/TrueCoach:** sin documentación de roster accesible.
- **Orangetheory:** manual interno del coach, vista del coach con historial/cumpleaños, seguimiento del "missed guest".
- **WHOOP, Noom, Hinge, Sword:** documentación oficial de segmentación para intervención humana en las primeras semanas o en recaída; solo comparadores de terceros y notas periodísticas.
- **Guía de la AEPD o del CEPD sobre acceso del entrenador a datos de lesión** y consentimiento por tipo de dato en gimnasios.
- **Estudios de fatiga de alertas en entornos de fitness**; estudios de cuántas banderas por pantalla tolera un instructor.
- **Evidencia de efecto** de cualquier lista de accionables o bandera de roster sobre retención o satisfacción. Ningún vendedor publica un estudio; las cifras de retención citadas son de marketing.
- **Foros de coaches (Reddit):** bloqueado.
- **Estigma por etiqueta "lesionado" o "registro negativo"** en gimnasios: no hay estudios específicos; solo la literatura general de expectativas del entrenador.
- **Peloton:** criterio con el que los instructores eligen a quién nombrar.
- **Evidencia de que una bandera de "bienestar bajo" actuada por el entrenador mejora algún resultado** (la literatura valida el cuestionario como medida, no la intervención).

---

## 6. Las 5 afirmaciones de las que estoy menos seguro

1. **Wodify Spotlight y Milestones (alcance, ventanas de tiempo, texto exacto del consejo).** Vienen del teardown previo; todas las páginas de ayuda de Wodify devolvieron 403 al reintentar. Si el diseño se apoya en "Spotlight en el detalle de clase", conviene reabrir esa página a mano.
2. **Mindbody: ícono de regalo en la semana del cumpleaños y notificaciones instantáneas a staff por primera visita.** La primera sale del resumen de una página de capacitación de Booker (no confirmé que sea texto de Mindbody) y la segunda de una sola página localizada de marketing. Pueden no existir como están descritas.
3. **Las cifras de Bedford (44%, 20%, 80%; 24,3 vs 77,6 bajas por 1.000).** Son de prensa del sector y diapositivas; sin muestra, sin método, sin publicación revisada por pares; la comparación 123,5 vs 39,9 no es aleatorizada. Sirven como dirección ("hablarle al socio en visitas distintas se asocia a menos bajas"), no como magnitud.
4. **Les Mills: "57.5% dejan el club por poco valor, mala guía e inducción" atribuido a Armitage 2005.** Creo que la atribución es incorrecta y no pude abrir el paper. Tampoco tienen fuente las cifras de 42% y 50%. No usarlas.
5. **Que "ACSM 2015: 54,2% de adultos derivados antes de cualquier ejercicio" y las tasas de anulación de alertas (46 a 96%, 79,8%, 85 a 99% de alarmas innecesarias) sean extrapolables a un gimnasio.** Los números vienen de snippets o de un preprint, y son de contextos clínicos (órdenes médicas, monitores de UCI), no de un instructor mirando una lista de 6 a 16 personas. Son un argumento de precaución ("más banderas no es mejor"), no una cifra para fijar un tope.

Lectura adicional de dudas menores: el OTF "15 minutos" (el FAQ abierto) frente al "30 minutos" de tu pedido y de algunas notas de prensa; y la cita de que PushPress Member Intel "returns after two months off" es un ejemplo del texto, no una regla de umbral.

---

## 7. Índice de URLs principales (por tipo de fuente)

Documentación oficial abierta:
- https://support.marianatek.com/en/articles/2237603-what-are-reservations-and-user-tags
- https://support.marianatek.com/en/articles/1987088-how-do-i-add-and-delete-a-note-to-a-class-roster
- https://support.marianatek.com/en/articles/9491826-how-do-i-manage-customer-notes-in-the-biz-app
- http://support.marianatek.com/en/articles/6179907-can-i-prioritize-the-order-of-tags-on-the-roster
- https://academy.arboxapp.com/lesson/check-in-interface
- https://www.pushpress.com/features/member-intel
- https://updates.pushpress.com/en/staff-app-v174-staff-notes
- https://intercom.help/coachrx/en/articles/10047306-navigating-your-coachrx-dashboard
- https://support.en.athletemonitoring.com/support/solutions/articles/13000119545
- https://helpdesk.resy.com/en_us/how-to-add-visit-notes-and-guest-notes-in-resyos-BkmZfvmI_.md
- https://www.orangetheory.com/en-us/faq
- https://www.lesmills.com/us/articles/6-ways-to-retain-new-members
- https://www.crossfit.com/pro-coach/coaching-tips-crossfit-onramp
- https://gdpr-text.com/en/read/article-9/ y https://gdpr-text.com/en/read/recital-35/

Guías y blogs de vendedores (abiertos):
- https://www.pushpress.com/blog/how-ai-coaching-tools-help-gym-coaches-build-stronger-member-relationships
- https://www.pushpress.com/blog/the-power-of-a-new-gym-members-first-day
- https://www.mindbodyonline.com/business/education/blog/30-day-playbook-turning-new-clients-longterm-members
- https://sevenrooms.com/en/blog/how-to-elevate-your-hospitality-and-drive-repeat-revenue-with-auto-tags/
- https://www.glofox.com/blog/abc-glofox-pro-app-explainer/
- https://ideas.abcfitness.com/forums/167887-coach-trainer-abc-trainerize/suggestions/51146557-group-class-attendee-info
- https://acefitness.org/continuing-education/certified/september-2024/8712/how-to-overcome-the-reversibility-principle-and-help-your-clients-get-back-on-track
- https://www.healthclubmanagement.co.uk/health-club-management-features/Reaching-capacity/33439
- https://www.slideshare.net/slideshow/keeping-health-club-members-dr-paul-bedford-ihrsa-2009-7364610/7364610
- https://www.hunton.com/privacy-and-cybersecurity-law-blog/article-29-working-party-clarifies-scope-health-data-processed-lifestyle-wellbeing-apps
- https://www.economistjurist.es/actualidad-juridica/sancion-de-10-000-euros-por-obligar-a-ceder-datos-de-salud-para-acceder-al-gimnasio/

Solo snippet (confirmar antes de citar): páginas de ayuda de Wodify (Retain, estados de cliente, Milestones), Momence, Mindbody/Booker, F45, Barry's, Peloton, Ritz-Carlton, OpenTable, Physio-Pedia, NHS Glasgow, JOSPT 2020, Medicina 2025, STarT Back (PubMed), ACSM 2015, BJSM Saw 2016, JSSM Saw 2015, PMC McCall 2023, Coventry 2023, Poly 2020, O'Sullivan 2025, Ray 2026, Joint Commission 2013, Cowan 2010, Horn & Lox, Sinclair & Vealey, Sheffield 2020.
