# Encuentros: cómo resuelven los eventos otras apps

Investigación del 2026-11-26. Etiquetas: [P] ayuda oficial o nota de la empresa, [S] prensa o terceros, [E] extracto de buscador (no leí la página completa). Lo de Strava, Orangetheory y Wodify ya está en `teardown-bigg-strava.md` (ficha S5) y `teardown-orangetheory-box.md` (§5): no lo repito.

## 1. Resumen

- Casi todas dejan **dos respuestas claras** (voy / no voy). "Tal vez" sobrevive en WhatsApp y en eventos privados de Facebook; Spond y Heja no lo tienen y Facebook lo sacó de los públicos.
- El invento que reemplaza al "tal vez" es **"me interesa"**: recibís avisos pero no contás como asistente (Facebook).
- Con cupo, el patrón es **primero en llegar, y lista de espera** con oferta al primero de la fila (Spond, Meetup). Luma lo resuelve a mano: el organizador aprueba.
- **+1** es un interruptor del organizador, con tope (WhatsApp, Partiful, Meetup).
- Quiénes van: el organizador ve todo agrupado por respuesta; los demás ven un contador o una lista que el organizador puede apagar. Cuando hay privacidad, la ofrece el invitado ("ocultar mi respuesta", Facebook).
- Avisos: pocos y fijos. Recordatorio entre 1 día y 1 hora antes, y aviso de cambios o cancelación solo a quienes dijeron que van.
- Recurrentes: una serie, pero **cada fecha es su propio evento** con su propia respuesta (Spond, Luma, Meetup).
- Asistencia real: la registra el organizador (lista o QR). Spond la hace después y **bloquea** la respuesta. Strava la infiere por GPS (ficha S5).
- Después del evento: fotos compartidas en la misma página (Apple Invites, Partiful).
- Lo que sale mal: "sí" que no se cumple, textos en exceso, y pasos para entrar (cuenta, pago) que dejan gente afuera.

## 2. Tabla comparativa

| App | Estados de confirmación | Quiénes van | Cupo y lista de espera | Recurrentes | Asistencia real |
|---|---|---|---|---|---|
| Facebook Events | Públicos: Asistiré / Me interesa. Privados: Asistiré / Tal vez / No asistiré [P](https://web.facebook.com/help/317897961560790?_rdc=1&_rdr) | El organizador ve grupos por categoría; el invitado puede ocultar su respuesta en eventos públicos; "Mostrar lista de invitados" es opción del organizador [P] (misma URL) | NO VERIFICADO | Cada instancia apunta a un evento padre [P](https://developers.facebook.com/docs/content-library-and-api/content-library-api/guides/fb-events); respuesta por fecha NO VERIFICADO | NO VERIFICADO |
| WhatsApp | Asistiré / Asistiré con invitado / Tal vez / No asistiré [P](https://faq.whatsapp.com/3855462068110340/?cms_platform=web); en comunidades solo Asistiré y Tal vez [P](https://faq.whatsapp.com/2127363544304650/?cms_platform=web) | El organizador ve Asistiré / Tal vez / No / Sin respuesta [P](https://faq.whatsapp.com/1320152443441598/?cms_platform=android); lo que ven los demás: NO VERIFICADO | Sin tope documentado | NO VERIFICADO | No |
| Meetup | Voy / No voy; híbridos eligen presencial u online al responder [P](https://www.meetup.com/blog/meetup-product-release-notes/) | Lista con primerizos y anfitriones marcados; "Quién estará" solo para organizadores y Meetup+ [P] (misma URL); visibilidad para el resto: NO VERIFICADO | Tope activa lista de espera automática; pasan primero los Meetup+ [E](https://help.meetup.com/hc/en-us/articles/41229648295181-How-to-Join-an-Event-Waitlist-on-Meetup); topes de invitados separados por formato | Editar "este evento" o "este y los siguientes" [P](https://www.meetup.com/blog/meetup-product-release-notes/); respuesta por fecha NO VERIFICADO | Check-in con QR desde 1 hora antes, marca de ausente [P] (misma URL); historial por miembro [E](https://help.meetup.com/hc/en-us/articles/42877005264397-How-to-view-a-member-s-attendance-history-in-your-group) |
| Luma | Voy / No voy / Pendiente de aprobación / Lista de espera / Invitado [P](https://help.luma.com/p/managing-your-guest-list) | Visibilidad para invitados: NO VERIFICADO | Tope por evento; la lista de espera la aprueba el organizador a mano, y no se llena sola [P](https://help.luma.com/p/waitlist) | Clonar hasta 30 eventos separados, sin lista de invitados [P](https://help.luma.com/p/multi-session-recurring-events) | QR o búsqueda por nombre; estado "Check-in hecho" [P](https://help.luma.com/p/managing-your-guest-list) |
| Partiful | Voy / No puedo; "tal vez" visible para otros [S](https://worldspiritsockpuppet.substack.com/p/things-i-hate-about-partiful) | Los que respondieron ven quién más va, si el organizador lo permite [P](https://help.partiful.com/hc/en-us/articles/26526377667739-Why-use-Partiful) | Tope con lista de espera y límite de +1 por invitado [P](https://help.partiful.com/hc/en-us/articles/28901391959963-How-do-I-modify-the-types-of-RSVPs-that-are-allowed) | NO VERIFICADO | Existe un artículo de "personal de check-in" (solo leí el título); fotos de invitados en la página después [P] |
| Apple Invites | Detalle de respuestas: NO VERIFICADO | El invitado controla cómo se muestran sus datos [P](https://www.apple.com/newsroom/2025/02/introducing-apple-invites-a-new-app-that-brings-people-together/) | El organizador aprueba o rechaza pedidos [P](https://support.apple.com/en-tm/guide/apple-invites/welcome/ios) | NO VERIFICADO | Álbum compartido en cada invitación [P] |
| Spond | Participo / Declino / Sin responder; sin "tal vez" [P](https://help.spond.com/app/en/articles/129730-features-in-events) | Lista para administradores; en eventos de club solo ellos ven a los invitados [P](https://help.spond.com/en/articles/75777-faqs-events-in-spond-club); vista del socio: NO VERIFICADO | "Máximo" por orden de llegada, lista de espera con oferta por notificación al primero [P](https://help.spond.com/app/en/articles/129730-features-in-events); eventos de club: sin tope ni lista | Cada ocurrencia se invita con anticipación configurable; "editar solo esta ocurrencia" [P] (misma URL) | El administrador pasa lista el mismo día; bloquea la respuesta y exporta historial con porcentajes [P](https://help.spond.com/app/en/articles/131887-register-attendance-and-download-history) |
| Heja | Voy (tilde verde) / No voy (X) / Sin responder, con nota opcional [P](https://help.heja.io/en/articles/14643676-how-to-rsvp-to-an-activity-in-heja) | NO VERIFICADO | NO VERIFICADO | Interruptor "repetir" al crear [E](https://help.heja.io/articles/2455312-how-when-are-activity-reminders-sent-out) | Estadísticas de asistencia en plan pago [E] |
| Mindbody, Glofox | Reserva (no RSVP); Mindbody: la lista de espera de un curso la inscribe el personal [E](https://support.mindbodyonline.com/s/article/How-do-I-have-my-workshop-show-on-my-classes-tab?language=en_US) | NO VERIFICADO | Glofox: la lista avisa por mail y push, gana el primero que reserva [E](https://support.glofox.com/hc/en-us/articles/46477329605524) | Mindbody: clase = recurrente; curso = fechas puntuales con cierre [E] | Por la reserva y el ingreso a clase |
| Wodify, TeamUp, Eventbrite, Peloton, Nike Run Club | NO VERIFICADO | NO VERIFICADO | NO VERIFICADO | NO VERIFICADO | NO VERIFICADO |

## 3. Tipos de evento y qué cambia en pantalla

| App | Tipos | Qué cambia |
|---|---|---|
| Facebook | Público / privado | Cambian las respuestas posibles ("me interesa" solo en públicos) [P] |
| Luma | Presencial / online / híbrido; público / privado / solo socios [P](https://help.luma.com/p/creating-an-event) | Presencial: mapa con pin movible hasta 1 km (útil para "entrada del parque"). Online: link único por invitado |
| Meetup | Presencial / online / híbrido | Topes y precios separados por formato; el invitado elige cómo va |
| Spond | Evento / partido [P](https://help.spond.com/app/en/articles/129730-features-in-events) | El partido suma goles y voto del mejor jugador. Todo evento tiene "hora de llegada" distinta de la de inicio, y respuesta por defecto "Participo" (recomendada para entrenamientos semanales) |
| Mindbody | Clase / curso | Curso: con fecha de cierre, no mezclar con la grilla de clases (riesgo de sobreventa) [E] |
| Glofox | Clase / curso / evento / evento virtual | El virtual lleva link de transmisión en la reserva [E](https://www.glofox.com/faq/) |
| Strava | Social / Workout / Competition | Ficha S5 |

Lo que se repite: el **tipo cambia pocos campos** (mapa o link, cupo, grupos de ritmo), no la estructura de la página.

## 4. Ideas aplicables a El Templo

### Para la página del encuentro
1. **Dos botones: "Voy" y "No voy", más "Me interesa" opcional.** Sale de Facebook, que sacó "tal vez" de los públicos porque se usaba para recibir avisos sin compromiso [S](https://www.webpronews.com/facebooks-maybe-button-the-worst-thing-about-events-is-finally-dead). "Me interesa" da avisos sin inflar el contador.
2. **Quiénes van: caras apiladas, contador y lista completa.** Con una opción del alumno para **ocultar su respuesta** a los demás (Facebook, Apple Invites). Evita exponer de más.
3. **Acompañante como interruptor por encuentro, con tope.** WhatsApp ("Asistiré con invitado"), Partiful (límite de +1). En la fiesta sin cupo sirve; en la masterclass con cupo se apaga.
4. **Dos horas: "empieza" y "llegá a las".** Spond. Sirve para entrenamiento en la playa o caminata con punto de encuentro.
5. **Punto de encuentro con pin ajustable.** Luma. La playa y la caminata no tienen dirección exacta.
6. **Fotos del encuentro en la misma página después.** Apple Invites, Partiful. Cierra el ciclo y alimenta "fuiste a X".

### Para la tarjeta de la pantalla principal
7. **Estado propio en la tarjeta ("Vas" o "Anotate") más lugares que quedan si hay cupo.** Spond y Strava (el botón se bloquea al llenarse el cupo, ficha S5). Un solo toque, sin entrar a la página.
8. **Banner "Cambió el lugar" o "Se canceló" sobre la tarjeta** para quienes dijeron que van. WhatsApp avisa por separado cambio de fecha, hora y lugar, comienzo y cancelación [P](https://faq.whatsapp.com/1320152443441598/?cms_platform=android).

### Para las reglas
9. **Cupo con lista de espera automática y oferta por notificación al primero de la fila.** Spond. Luma lo deja manual y le suma trabajo al staff; Meetup prioriza pagos, que acá no aplica.
10. **Fecha límite para anotarse y bajarse.** Spond: pasada la fecha, bajarse exige escribir al administrador. Reduce el cupo vacío en la masterclass.
11. **Avisos mínimos y fijos:** al publicar, recordatorio 1 día y 1 hora antes (Luma [E](https://help.luma.com/p/notification-types)), recordatorio solo a quienes no respondieron (Spond), y cambios o cancelación solo a quienes dijeron "voy". Sin textos de confirmación inmediatos.
12. **Recurrentes: una serie, una página por fecha, respuesta por fecha.** Spond y Luma lo hacen así. Spond permite "editar solo esta fecha" y Meetup "esta y las siguientes". Para el entrenamiento en la playa, evaluar "anotarme en todas" con baja por fecha (la respuesta por defecto "Participo" de Spond).
13. **Asistencia: el staff pasa lista el mismo día y eso bloquea la respuesta del alumno.** Spond. Guarda "dijo que iba" separado de "fue" y alimenta el historial. QR de ingreso como alternativa (Luma, Meetup).

## 5. Qué evitar

- **Un "sí" que no se cumple.** Meetup admite que la gente dice sí cuando solo está interesada y se olvida de cambiarlo [S](https://medium.com/meetup/experiments-to-boost-your-show-ups-a62ce5677278). Un organizador cuenta que solo viene la mitad de los "sí" (anécdota). Meetup probó un recordatorio a las 2 horas con mejora leve.
- **"Tal vez" público.** En Partiful se ve para todos y lo describen como una interacción social que se quería evitar; además se oculta quién va hasta responder [S](https://worldspiritsockpuppet.substack.com/p/things-i-hate-about-partiful).
- **Textos por todo.** La misma nota se queja de un texto por cada fiesta y de confirmaciones inmediatas.
- **Lista que expone de más.** Facebook obliga a ofrecer ocultar la respuesta en públicos. Un informe de un error que mostraba respuestas ocultas es una sola anécdota: NO VERIFICADO.
- **Pasos para entrar.** Apple Invites exige iCloud+ al organizador y genera fricción al invitado con correo no Apple [S](https://forums.macrumors.com/threads/testing-apples-new-invites-app-for-event-planning.2448773).
- **Aprobación manual de la espera.** En Luma las retenciones de pago vencen en una semana si nadie actúa [P](https://help.luma.com/p/waitlist).
- **Mezclar eventos con la grilla de clases.** Mindbody lo desaconseja por sobreventa [E].
- **Reglas de cupo distintas por tipo sin avisarlo.** En Spond, los eventos de club no tienen tope, recurrentes ni espera, y los de grupo sí [P](https://help.spond.com/en/articles/75777-faqs-events-in-spond-club).
- **Mapa roto.** Strava, ficha S5.

## 6. Lo que no pude verificar

- **Facebook:** orden de la página, lista de espera, recurrentes por fecha, avisos hoy. Las categorías de respuesta salen de la ayuda oficial en español; el resto de Facebook es de prensa antigua (2015).
- **WhatsApp:** qué ven los demás de la lista; recordatorios: el blog del 2026-11-05 solo dice que el organizador puede fijar recordatorios propios, sin detalle de los automáticos.
- **Meetup:** visibilidad de la lista para miembros; RSVP en recurrentes; la ayuda oficial devolvió 403, solo tengo extractos. Luma dice en su comparación que Meetup no tiene QR; Meetup tiene un artículo de QR: conflicto sin resolver.
- **Luma:** quién ve la lista; series (su página de precios habla de "serie completa", otra describe eventos clonados separados).
- **Partiful, Apple Invites, Heja:** estados exactos de respuesta, recurrentes, quién ve la lista (Heja).
- **Mindbody y Glofox:** páginas de eventos en la app del socio, lista de asistentes, tipos de evento.
- **Wodify (sin módulo de eventos encontrado), TeamUp, Eventbrite, Peloton, Nike Run Club:** sin ayuda oficial hallada. Solo vi que Peloton y Nike piden RSVP gratis en sus eventos presenciales, por páginas sueltas.
- **Spond:** el motivo de no tener "tal vez" (existe un artículo, no lo pude leer).
- **Strava:** recordatorios a quienes tocaron "Estoy" (ficha S5 no los cubre).
