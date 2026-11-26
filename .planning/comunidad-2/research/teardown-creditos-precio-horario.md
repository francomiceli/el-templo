# Teardown: membresías por créditos con precio variable según horario

Fecha de la investigación: 2026-11-26. Metodología: texto crudo de centros de ayuda (vía la API pública de Zendesk de ClassPass, que sí responde aunque la web da 403), páginas oficiales de partners, términos legales, guías oficiales de Apple y Google, papers originales. Donde solo tuve el resumen de un buscador (no la página renderizada) lo marco **[SECUNDARIO]**. Lo no confirmado en fuente primaria: **NO VERIFICADO**.

Convenciones: "HC" = centro de ayuda oficial de ClassPass. Todas las URL `help.classpass.com/api/v2/help_center/en-us/articles/<id>.json` devuelven el mismo texto que la página `help.classpass.com/hc/en-us/articles/<id>`; cito la página.

---

## 0. Hallazgos más firmes (resumen ejecutivo)

1. ClassPass NO publica una tabla de precios en créditos. El costo cambia solo, por un algoritmo ("SmartRate") que ajusta en tiempo real según popularidad, hora, y cercanía a la clase, con un piso confidencial por estudio. El usuario solo ve el número de créditos; la explicación es genérica.
2. Los créditos de ClassPass vencen cada ciclo, salvo un rollover acotado: solo lo comprado, hasta la cantidad de créditos del plan siguiente (mínimo 10). Si cancelás, perdés todo. Esto está en demanda colectiva en EE.UU. (Blackburn v. ClassPass, 2025).
3. La queja textual más repetida: "la misma clase cuesta más créditos" (2018: "9 créditos → 20"; 2026: "7 → 14 en mi cuarta reserva"). ClassPass lo niega como personalización pero admite promos por frecuencia/primera visita.
4. Mindbody: el dueño define piso y techo por clase; Mindbody fija el precio dentro del rango "a su sola discreción". Sin resultados cuantificados publicados. Pide poner 30-75% del horario bajo la regla.
5. Único dato cuantitativo del lado de la plataforma (correlacional, de ClassPass, 2024, EE.UU.): partners con SmartRate ~20% más pagos, 2x visitantes nuevos, ~14% más ocupación. No es experimento.
6. No encontré NINGÚN estudio riguroso sobre precio por franja horaria en gimnasios que mida cuánta gente se mueve a horarios vacíos.
7. Tiendas: Apple 3.1.3(e) exige NO usar IAP para servicios físicos consumidos fuera de la app; Google Payments policy dice que Play Billing "must not be used" para servicios físicos (nombra "gym memberships"). Ver la advertencia sobre créditos como moneda intermedia en la sección (b).
8. Argentina/España: no encontré norma específica sobre vencimiento de créditos/bonos de gimnasio. Pendiente de consulta legal.

---

## 1. CASO 1: ClassPass (sistema de créditos)

### 1.1 Regla exacta de precio en créditos

- Texto oficial: "The number of credits needed to book an offering will vary and is determined based on a variety of factors, including venue requirements, time of day, time until offering, equipment, facilities, whether a promotion is applied (for example, a promotion for a first visit), location, pricing, popularity, and other characteristics." Ejemplo oficial: un horario pico "is likely to require more credits" que el mismo ofrecimiento a media tarde. "Credit amounts are not guaranteed." Fuente: https://help.classpass.com/hc/en-us/articles/360002360052-How-are-credit-amounts-determined (HC, "Last updated: August 2026").
- Cambia solo, no es franja fija publicada: "From week to week, you may see the same reservation listed for a different number of credits ... as demand for the class changes, or depending on how close to the start time of the class you're booking. Businesses on ClassPass may choose to dynamically price their spots ... or choose to make time-limited promotions depending on how often a customer has visited their studio before." También menciona que el usuario puede ser parte de "a research and development initiative where we evaluate different promotional offerings". Fuente: https://help.classpass.com/hc/en-us/articles/40825253236877-Why-do-class-credits-vary-from-week-to-week
- Blog oficial (publicado 2026-02-10) lista 5 factores: precio directo del estudio, interés por la clase, hora y día, tipo de clase/equipamiento, ubicación. "Credit amounts reflect a mix of the studio's direct rates, class interest, and user willingness to pay." También: "A studio may require lower credit amounts during off-peak times to help fill more spots." Fuente: https://classpass.com/blog/how-classpass-credits-work/ (leído vía proxy de lectura; el sitio da 403 a bots).
- "Myth Busters" (2026-02-10): un solo set de reglas "demand-based" para todos; el sistema NO usa historial individual, cuántas veces vas a un estudio, demografía, ni reglas por usuario. Aclara que "If demand spikes unexpectedly for an off-peak time, the credit amount can increase, even if the time looks 'off-peak' on the clock". Fuente: https://classpass.com/blog/classpass-myth-busters-credits-and-pricing/
- Mecanismo del lado del partner (SmartRate): ajusta créditos "in real time based on factors like class popularity, class time, and proximity of booking to class time" con un piso confidencial (porcentaje de la tarifa directa del estudio). Baja créditos con poco interés, los sube cuando la clase se acerca a llenarse. Fuente: https://classpass.com/partners/blog/what-is-smartrate (2025-11-13) y https://classpass.com/partners/blog/classpass-payouts-pricing-policies-rates (2026-02-27).
- Frecuencia de cambio: "SmartRate is optimizing in the background every day"; también usa patrones históricos: "A class with fewer bookings today may still show a higher credit amount if similar classes typically fill closer to the start time." Optimiza ingreso total de la clase, no el pago por reserva: "several bookings at a lower credit amount can generate more total revenue than one booking at a higher credit amount". Fuente: https://classpass.com/partners/blog/smartrate-insights (2026-07-13, entrevista a la Head of Business Analytics).
- Algoritmo, según el VP de Pricing (entrevista; fecha NO VERIFICADA, snapshot Wayback del 2025-10-12): "Our team builds class-specific demand curves that predict how user purchase behavior varies depending on class price"; "We give studios control over their price so that it never goes below a certain floor, and we incorporate their direct fill so we're not cannibalizing"; maximiza "the price we show a potential customer times the probability they will buy". Ejemplo: $30 con 10% de probabilidad = $3 esperado; $20 con 30% = $6. Fuente: http://web.archive.org/web/20251012193320/https://classpass.com/afterclass/the-future-of-dynamic-pricing-in-the-fitness-industry/
- Con cuánta anticipación queda fijo el precio de una clase ya reservada: **NO VERIFICADO**. El HC solo dice que al cancelar a tiempo "the credits used for the reservation will be automatically returned". No encontré texto que diga si el precio cobrado puede cambiar después de reservar (por lógica, se descuenta lo que se vio al reservar; es inferencia mía).
- Hubo un test explícito con frecuencia por estudio en 2017: "Costs rise the more a member goes" y "off-peak class might cost half a class credit", test en SF y Chicago, sin resultados publicados. Fuente: https://techcrunch.com/2017/09/20/classpass-begins-testing-variable-pricing-as-it-expands-beyond-studio-fitness/
- Precio base en 2018: plan $45 = 27 créditos, $75 = 45, $135 = 90. Inputs del algoritmo según TechCrunch: hora, día, clima, ubicación "and other factors". Fuente: https://techcrunch.com/2018/03/01/classpass-introduces-credits/ . Planes y precios actuales: **NO VERIFICADO** (el HC dice que varían por ciudad: https://help.classpass.com/hc/en-us/articles/205037305-How-much-does-a-ClassPass-membership-cost).

### 1.2 Qué ve el usuario y cómo se le explica

- Ve un número de créditos por clase en la app; no publican un tarifario ("ClassPass does not publish studio credit rates outside the app" según una guía de terceros, **[SECUNDARIO]** aSweatLife vía buscador). La explicación oficial es la lista de factores arriba. No hay explicación por clase del "por qué cuesta más".
- Consejo oficial: "book as early as possible and ... make reservations during off-peak times" (HC 360002360052).
- El 2018 trajo "ClassPass blog: members could 'play [their] credits right' using the new sliding scale" y el CEO dijo por Twitter "If you see the higher prices the usual allocation is gone ... you can filter them out". Fuente: https://www.refinery29.com/2018/03/192761/classpass-credit-change-membership-twitter-reaction-cost

### 1.3 Vencimiento, traspaso, saldo sobrante

- Los créditos vencen "at 11:59 PM on the day before your renewal — unless they qualify under our rollover policy". Solo rueda lo COMPRADO (top-up/add-on), hasta la cantidad de créditos del plan siguiente; "If you've purchased more credits than your plan allows to roll over, any extras will expire"; si el plan siguiente tiene menos de 10 créditos, igual pueden rodar hasta 10. Créditos de prueba y los no comprados no ruedan. "If you cancel your membership: All remaining credits ... will be forfeited on the last day of your billing cycle." "this policy ... may change at any time without notice." Los créditos "have no cash or set value, are not transferable, or refundable". Los gift cards, en cambio, "never expire". Fuente: https://help.classpass.com/hc/en-us/articles/209367426-Do-my-credits-roll-over (HC, "Last updated: October 2026").
- Compra de créditos extra: "Top-up" (compra exacta de los que faltan para esa reserva) y "Add-on pack"; disponibles al instante, no cambian la fecha de renovación, "all credit purchases are final and non-refundable", y los extras están sujetos al rollover. Fuente: https://help.classpass.com/hc/en-us/articles/50550825669389-How-do-I-buy-more-credits
- Historia del rollover: en 2018 TechCrunch decía "Unused credits roll over to the next month" sin tope (según el resumen que obtuve de la nota). La regla de tope actual es posterior; la fecha del cambio: **NO VERIFICADO**. Fuente 2018: https://techcrunch.com/2018/03/01/classpass-introduces-credits/
- Quejas de breakage (Trustpilot, noviembre 2026), textuales: "I had 70 credits left in total: 40 from this cycle plus 30 rollover, worth over $130 in classes I had already paid for." (Ida, 2026-11-23); "Instead, your credits expire when the membership renews, which makes absolutely no sense." (Malika, 2026-11-22); "You cancel your membership and they steal the remaining credits you had unitl next cycle" (Francisco, 2026-11-20); "I had no idea that ClassPass would instead fully cancel my membership and forfeit all my unused credits, worth over $230." (Amirmasoud HD, 2026-03-15). Fuente: https://www.trustpilot.com/review/classpass.com?stars=1
- Litigio: Blackburn v. ClassPass USA LLC, caso 3:25-cv-06109, presentado 2025-07-21; alega que los créditos son "gift cards/certificates" bajo ley federal (CARD Act) y no pueden vencer en menos de 5 años; también cita la ley de California contra vencimiento de gift certificates. Estado actual: **NO VERIFICADO** (la nota solo llega al 2025-08-07). Fuente: https://www.classaction.org/news/classpass-class-action-challenges-platforms-30-day-credit-expiration-policy

### 1.4 Cancelación tardía y no presentarse

- Ventana general: 12 horas antes del inicio sin cargo; "or earlier, if an earlier deadline ... is communicated". Dentro de las 12 h: los créditos vuelven a la cuenta, y se cobra una multa en dinero a la tarjeta. No-show: créditos vuelven, se cobra multa de "missed reservation". "At its discretion, ClassPass may choose to keep the credits instead of charging the fee." Patrones de cancelación frecuente pueden traer "additional processing time of certain future reservations or restricted inventory access". El monto se muestra en la política de cada reserva. Fuente: https://help.classpass.com/hc/en-us/articles/207942743-How-do-late-cancel-and-missed-reservation-fees-work
- Tabla (antes de impuestos): España €8-52 tardía / €10-58 no-show; EE.UU. $10-56 / $12-62; Alemania €11-56 / €13-62; Reino Unido £9-37 / £11-41. Misma fuente.
- Excepción de gimnasios en el plan off-peak ilimitado: "By default, no fee applies to gym reservations". Fuente: https://help.classpass.com/hc/en-us/articles/48243610773133-How-does-ClassPass-unlimited-off-peak-gym-plan-work
- Quejas textuales: "I've recently identified multiple instances where ClassPass charged me a £19 no-show fee" (Anna, 2026-11-12); "I was charged two missed-reservation fees for classes I attended" (NB, 2026-11-13); "Customer service thought it appropriate to just refund my credits and expected me to be happy they waived the cancellation fee" (Kelsy Meyer, 2026-11-23). Fuente: https://www.trustpilot.com/review/classpass.com?stars=1
- Al partner se le paga igual si cae en SU ventana de cancelación tardía (hasta 12 h). Fuente: https://classpass.com/partners/blog/classpass-payouts-pricing-policies-rates

### 1.5 Efecto sobre la demanda (separar dato de marketing)

- **Marketing/datos de empresa, correlacionales:** "In 2024, partners using SmartRate averaged ~20% higher ClassPass payouts, over 2x more new visitors, and ~14% higher class fill rates compared to partners not using SmartRate. (Based on a comparison of average outcomes for SmartRate and non-SmartRate U.S. fitness partners in 2024. Results vary.)" Fuentes: https://classpass.com/partners/how-it-works y https://classpass.com/partners/blog/classpass-smart-tools-helps-grow-revenue . Es comparación de promedios, no prueba causalidad.
- **Afirmación de principios, sin cifras:** "Dynamic pricing also smooths demand across class times... When all classes at a studio are priced the same..., customers tend to crowd into the most desirable options." (VP de Pricing). Fuente: la entrevista de arriba (Wayback).
- **Dato de la empresa 2018:** el CEO dijo a Refinery29 que "over 40% of members have booked these premium spots" (se refiere a plazas premium nuevas, no a movimiento hacia horarios valle). Fuente: https://www.refinery29.com/2018/03/192761/classpass-credit-change-membership-twitter-reaction-cost
- Estudios independientes del efecto en demanda por horario: no encontré (ver sección de lo no encontrado).

### 1.6 Efecto sobre ingresos y socios fieles

- Contexto del cambio de ilimitado a créditos: el 2016-11-02 ClassPass eliminó el plan ilimitado. CEO: "For every class taken, we paid our studio partners. The more classes that were taken, the more we paid. ... We simply couldn't make the plan work for our business." Los precios se habían subido: en NYC ilimitado a $200 y core (10 clases) a $135; en algunas ciudades subieron dos veces en un año. Los ilimitados pasaron a "core" con 10 clases gratis extra por mes durante 3 meses. Fuente: https://fortune.com/2016/11/02/classpass-ends-unlimited-class-package/ . Este es el testimonio directo de canibalización por el socio más fiel (el que usa más).
- Reacción de usuarios 2016 (tuits citados por CNBC): "OH MY GOD #classpass BACKSTABBED the most loyal customers!", "Fundamentally misreading of customers. Probs the end." Fuente: https://www.cnbc.com/2016/11/02/google-backed-fitness-club-service-enrages-members.html . Bajas efectivas tras el cambio: **NO VERIFICADO**.
- 2017: el CEO dijo sobre el test de precio variable: "there's some people we don't work great for – like people who want more value for their money". Fuente: https://techcrunch.com/2017/09/20/classpass-begins-testing-variable-pricing-as-it-expands-beyond-studio-fitness/
- Percepción de injusticia: 2018 "Are you kidding me!!! A 9 credit class is 20 credits over the weekend? Is this a glitch or are you actually trying to rob me?" (Ashley Viaje, tuit; fecha no indicada) y "then I noticed the cost of most classes has gone up dramatically." (Hilary Davidson, 2018-03-02). Fuente: https://www.refinery29.com/2018/03/192761/classpass-credit-change-membership-twitter-reaction-cost . 2026: una usuaria dijo "I used to spend seven credits for a Sunday class at 11 am" y que subió a 14 hacia su 4.ª reserva; otros reportaron clases de 8-9 créditos pasando a 13-15. Fuente (nota de un agregador que cita Trustpilot y Reddit, fecha 2026-02-12): https://www.newsbreak.com/daily-mail-560402/4490541233317-classpass-forced-to-issue-clarification-over-credits-and-fees-after-being-flooded-with-complaints . ClassPass respondió: "Your frequency at a particular location doesn't make that location require more credits for you personally." (Myth Busters, arriba).
- Tensión que no pude resolver: la propia HC dice que los estudios pueden hacer promos "depending on how often a customer has visited their studio before", y el test 2017 incluía costo creciente por frecuencia. Las dos cosas pueden ser ciertas (promos sí, precio base personalizado no), pero la sospecha de los usuarios tiene un antecedente real.
- Lado estudios (partners), VICE 2020-02-06: "There's a total lack of transparency on their part," (dueño de Remedy Barre); "No one can ever give you a straight answer on why you made the money that you did that week," ; "essentially renting out spots in our classes and making the customers their customers, not our customers." ; pagos "maybe we make two or three dollars". Fuente: https://www.vice.com/en/article/classpass-is-squeezing-studios-to-the-point-of-death . ClassPass respondió que son una minoría ruidosa: https://www.vice.com/en/article/classpass-said-angry-studios-are-a-vocal-minorityhere-are-35-more-of-them/ (no leído en detalle).

### 1.7 Costo de operarlo

- El partner NO ajusta precios por clase: pacta un piso confidencial una vez (porcentaje de su tarifa directa) y SmartRate/SmartSpot operan solos: "optimized ... without requiring manual adjustments". Pagos mensuales vía Tipalti, en la primera semana del mes; NYC y algunos partners de Mindbody, quincenal. Fuente: https://classpass.com/partners/blog/classpass-payouts-pricing-policies-rates
- Soporte: ClassPass construyó "SmartRate Insights" en el Partner Dashboard porque "Partners have told us they want more transparency around SmartRate. Payouts can vary from class to class, and partners want to better understand why". Incluye mapa de calor de ganancias por día/hora y FAQ. Fuente: https://classpass.com/partners/blog/smartrate-insights . Esto es evidencia indirecta de que la variabilidad genera consultas/disputas; cantidad: **NO VERIFICADO**.
- Costo del lado usuario: soporte por chat; multas (arriba) con disputa por reembolso: una reseña dice "you only have a 2 week window to apply for a refund" (Anna, 2026-11-12, Trustpilot).
- Para el partner, ClassPass solo lista "excess capacity": SmartSpot decide cuántas plazas ofrece, con opciones "Minimum Spots" o "Release All (Auto-Open Window)" entre 2 y 72 horas antes. Fuente: https://classpass.com/partners/blog/classpass-smart-tools-helps-grow-revenue

### 1.8 Retrocesos / cambios posteriores

- 2016: se elimina el plan ilimitado (fuente arriba).
- 2017: test de "variable credit currency" en SF y Chicago.
- 2018-03: lanzamiento de créditos; backlash inmediato; ClassPass dijo que no había "revocado nada" y que el CEO respondió que las plazas caras "were not on CP before". Fuente Refinery29 (arriba). Corrección de la propia nota: "its original version misstated the new pricing".
- 2026-02: publica "Myth Busters" y explicación de transparencia tras las quejas (NewsBreak, arriba).
- 2026-11: reintroduce un esquema "ilimitado en horas valle" para gimnasios en Múnich y Fráncfort (ver Caso 3).
- Otro dato: ClassPass cambió a un "Early Access trial" sin saldo inicial de créditos (HC 42814492736013): https://help.classpass.com/hc/en-us/articles/42814492736013-What-is-the-ClassPass-Early-Access-trial

---

## 2. CASO 2: Precio dinámico dentro de UN estudio o cadena

### 2.1 Mindbody "Dynamic Pricing" (clases sueltas / drop-in)

- **Regla.** "automatically adjusts class prices to meet real-time demand" según asistencia pasada, hora y día; en clases presenciales el precio sube cuando se acerca la hora y se llenan las plazas, y es más bajo temprano; en clases virtuales baja si se frenan las inscripciones (pueden aparecer como "Last Minute Deals" en la app de Mindbody). Fuente: https://www.mindbodyonline.com/business/education/blog/how-dynamic-pricing-helps-your-business
- **Qué controla el dueño.** Mínimo y máximo "as low and high as you like for each class"; tipos de clase, cantidad de plazas, rango de precio; puede cambiar la configuración en cualquier momento; puede excluir clases solo para miembros. Sugerencia: mínimo ~50% por debajo del drop-in, máximo 30-35% por encima (ejemplo $20: mínimo $10, máximo $27); aplicarlo al 30-75% del horario; si pagás a los instructores por asistente, ajustar la paga. Revisar semanalmente; si no hay resultados tras el primer mes, ajustar. Fuente: https://www.mindbodyonline.com/business/education/blog/how-use-dynamic-pricing-increase-revenue-your-fitness-business (otra guía de Mindbody sugiere máximo 25% más: **[SECUNDARIO]**, PDF "Yoga Studio Pricing Guide", no leído directamente).
- **Quién fija el precio exacto.** Términos oficiales (última actualización 2021-09-14): el estudio entrega "Service Offering Criteria", que puede incluir pisos y techos; "within those limits Mindbody sets the price in its sole discretion" (Sec. 2); es un "yield management product" (Sec. 1.2); el estudio debe honrar las reservas y no puede cobrar a esos usuarios un cargo adicional ni tratarlos peor que a otros (Sec. 6); Mindbody no garantiza la exactitud de los cálculos (Sec. 9). Los términos NO dicen comisión ni quién es merchant of record. Fuente: https://www.mindbodyonline.com/company/legal/terms-of-service/dynamic-pricing
- **Comisión.** Un ejemplo en un blog habla de 15% por reserva (**[SECUNDARIO] NO VERIFICADO**, lo vi solo en un resumen de buscador); un PDF de Mindbody dice "a small marketing fee when you get a new customer" (**[SECUNDARIO]**). Contradictorios. En 2017 Mindbody cobraba "fees from these incremental transactions and subscription revenue for the dynamic pricing service". Fuente: https://www.fool.com/investing/2017/12/23/mindbody-takes-a-cue-from-the-airline-industry.aspx
- **Diseño original (2017).** Los dueños abren plazas no vendidas a NO miembros por la app y fijan reglas como "members able to reserve 75% of the class capacity"; el algoritmo usa historial de transacciones, popularidad de clase e instructor, tráfico y clima. Dato de Mindbody en esa nota: clientes suelen vender menos del 50% de su capacidad diaria. Misma nota de Fool; Refinery29 2017-09-27: https://www.refinery29.com/2017/09/174063/mindbody-app-dynamic-pricing
- **Resultados que publica.** Ninguno cuantificado. La guía oficial y el testimonio "Dr Pilates" solo afirman que "drives traffic to slower-selling classes and smooths demand" (https://www.mindbodyonline.com/business/education/blog/dr-pilates-testimonial). El caso "Hot Yoga Factory" cuenta una sola clienta que volvió por precio dinámico, usó 3 clases más y compró una membresía limitada (6 clases/mes), con la frase de la dueña "I hope that when people come from dynamic pricing, maybe they will move to a membership" (https://www.mindbodyonline.com/business/education/blog/hot-yoga-factory-testimonial). Fool 2017: "it will be awhile before Mindbody will see an impact in its earnings".
- **Qué ve el usuario / vencimiento / multas.** Un usuario ve un precio en dinero (no créditos) que cambia por hora; los términos no regulan cancelación de esas reservas (no abordado): **NO VERIFICADO**.
- **Efecto en fieles.** La arquitectura protege a los miembros (cupo reservado, solo plazas vacías, precios a no-miembros). Riesgo que el propio ClassPass nombra para estudios que lo hacen directo: "if you lower prices on your direct traffic then you are at great risk of giving away your pricing power" (Apter, Wayback arriba). Quejas de usuarios de Mindbody dynamic pricing: no encontré.
- **Retrocesos.** No hay indicio de que se haya retirado; sigue en blog 2024 y customer story 2025 (**[SECUNDARIO]**, resumen de buscador). Estado actual por plan y región: **NO VERIFICADO**.
- **Costo de operarlo.** El dueño fija rangos y revisa reportes (Attendance Analysis, Attendance with Revenue); el precio se mueve solo. Soporte/disputas: no encontré.

### 2.2 Otras plataformas de gestión

- Mariana Tek, Glofox, Momence, Wodify, Hapana: no encontré documentación oficial de precio dinámico por demanda/horario. Intercom de Mariana Tek tiene una colección de "Discounts" (no dinámica). Fuente: https://intercom.help/mariana-tek/en/
- Walla (software): su marketing dice que los créditos permiten "normalizar" precios por tipo de clase, instructor y costo (ej. 22 créditos presencial vs 10 livestream) — es precio por tipo, no por demanda. **[SECUNDARIO]**, texto de marketing. Fuente: https://hellowalla.com/blog/credits-boost-revenue-goals-and-retention
- Activity Messenger tiene una página "Dynamic pricing for classes and memberships" (https://activitymessenger.com/help/dynamic_pricing) pero el contenido que pude extraer fue solo navegación: **NO VERIFICADO**.

---

## 3. CASO 3: Cadenas con créditos/packs/membresías de horas valle

Honestidad: **no encontré una cadena de clases grupales que venda créditos propios donde una clase valle cueste menos créditos y tenga las reglas escritas** (fuera de ClassPass). Lo más cercano:

### 3.1 ClassPass "Unlimited Off-Peak Gym plan" (Múnich y Fráncfort; plataforma, no cadena) — reglas escritas
Fuente: https://help.classpass.com/hc/en-us/articles/48243610773133-How-does-ClassPass-unlimited-off-peak-gym-plan-work (HC, "Last updated: November 2026").
- Visitas ilimitadas a gimnasios participantes en horario valle incluidas en la mensualidad; el plan además trae créditos para horario pico, clases, etc.
- Horarios pico/valle "set by each participating gym". General: pico de 16:00 a 19:59 lunes a viernes y de 9:00 a 12:59 sábados y domingos; valle = todo lo demás. El gimnasio puede cambiar sus horarios. Cuenta la hora de check-in en hora local del gimnasio.
- Los gimnasios del plan se muestran a 0 créditos; si no estás en el plan, no ves qué gimnasios participan (limitación declarada).
- Sin multa por defecto en reservas de gimnasio; clases pueden seguir la política estándar con multa.
- Dato clave para tu caso: ClassPass volvió a ofrecer un "ilimitado" pero limitado a la franja vacía. Resultados publicados: ninguno.

### 3.2 PureGym "Off Peak" (cadena, Reino Unido) — membresía valle **[SECUNDARIO]**
- La página renderizada no pude recuperarla (devolvió banner de cookies). Según el resumen del buscador del propio texto de PureGym: "lower-priced option that gives you reduced access to your home gym at the quietest times of the day"; no disponible en todos los gimnasios; "the off-peak hours do vary from gym to gym"; se pueden reservar clases en esas horas hasta 8 días antes; precio publicado "from £17.99 a month + joining fee". Fuentes: https://www.puregym.com/what-is-an-off-peak-membership/ y https://www.puregym.com/help-centre/membership-info/what-s-puregym-off-peak . Qué pasa si entrás fuera de horario: **NO VERIFICADO**.

### 3.3 Solidcore (cadena, EE.UU.) — packs y clases "off-peak" en dólares **[SECUNDARIO]**
- Las páginas de precios por estudio listan "off-peak single class" y "off-peak 10-class package" más baratos. Según el buscador: Grand Central NY, 10-pack estándar $41/clase, off-peak single $39, off-peak 10-pack $35; definición: "off-peak classes are our regular 50-minute classes that tend to be offered outside of high-traffic class times". Para Denver el orden de las etiquetas no era claro. Fuentes: https://www.solidcore.co/ny/new-york/grand-central/pricing/ y https://www.solidcore.co/co/denver/rino/pricing/ . Las páginas renderizadas no mostraban los precios al leerlas yo; por eso NO VERIFICADO en detalle. Ahorro aproximado en NY: ~5% por clase en single, ~15% en 10-pack frente al 10-pack estándar según esas cifras. No es sistema de créditos sino de packs separados.

### 3.4 Psycle (Londres): créditos propios, SIN diferenciación valle verificada **[SECUNDARIO]**
- Membresías mensuales con créditos; créditos con fecha de vencimiento visible en "Credit History"; "If you cancel within 12 hrs of your class, your credit will be forfeited. Missed classes without cancellation will always result in forfeited credits." Fuente: https://psyclelondon.com/pages/terms-conditions y https://psyclelondon.com/pages/faqs . No encontré distinción pico/valle.

### 3.5 Argentina y España
- Argentina: no encontré gimnasio o estudio con créditos ni con cuota por franja. Los planes se cotizan por sesiones semanales (Crossfy: plan de 3 por semana $52.000 típico, de 2 por semana $49.000; pilates ~30% más caro) y por sede (Smart Fit "Smart" vs "Black"). Fuente Crossfy vía https://mercado.com.ar/negocios/gimnasios-la-cuota-tipica-para-entrenar-tres-veces-por-semana-llego-a-52-000 (nota del 2026-11-18). Sobre Smart Fit/Megatlon: resumen de buscador **[SECUNDARIO]** (https://www.cronista.com/infotechnology/entreprenerds/las-low-cost-llegaron-a-los-gimnasios-asi-podes-pagar-hasta-70-menos).
- España: Urban Sports Club se organiza por tiers con tope mensual de visitas (Essential/Classic/Premium/Max), no por franja (https://urbansportsclub.com/en/prices/madrid, **[SECUNDARIO]**). No encontré tarifa valle en Basic-Fit/Altafit/Metropolitan. ClassPass cobra en España multas de €8-52 / €10-58 (HC 207942743).
- Un estudio de pilates (Elevate, ubicación no indicada, **[SECUNDARIO]**) muestra packs con vencimiento por tamaño (10 clases = 8 semanas desde la primera; 5 clases = 5 semanas) y que cancelar con menos de 12 h descuenta la clase: https://app.punchpass.com/org/19348/passes/221487 . Es ejemplo de reglas de pack, no de valle.

### 3.6 Dato de contexto útil (Argentina)
- Informe Crossfy 2026 (8 millones de turnos reservados y 2,25 millones de clases, nov 2025 a oct 2026, 24 provincias): 18, 19 y 20 h concentran 38% de las reservas; el gimnasio típico ocupa 45% de sus plazas en hora pico y 38% promediando todas las horas; el pico semanal es el miércoles a las 19 h. Es una fotografía de oferta de turnos reservados en gimnasios que usan ese software, no de asistencia. Fuente: https://mercado.com.ar/negocios/gimnasios-la-cuota-tipica-para-entrenar-tres-veces-por-semana-llego-a-52-000

---

## 4. Preguntas puntuales

### (a) Cuota fija a créditos: efecto en frecuencia y retención

No encontré ningún estudio que mida el antes/después de un gimnasio pasando de cuota fija a créditos. Lo que hay son evidencias indirectas, en ambos sentidos:

**A favor de "pagar por uso reduce el uso" (o de que la cuota fija lo aumenta):**
- El CEO de ClassPass explicó la baja del ilimitado por costo: "The more classes that were taken, the more we paid" (Fortune 2016, arriba). Es consistencia interna con que ilimitado empuja el uso de los más frecuentes, pero es dato de empresa, sin cifras.
- Gourville y Soman (la nota de HBR 2002, vista vía reseñas): miembros que pagan anual entrenan mucho justo tras pagar y decae ("payment depreciation"); los que pagan mensual van de forma más regular. Fuentes **[SECUNDARIO]**: https://hbswk.hbs.edu/item/3107.html y https://www.wilsonquarterly.com/quarterly/_/feel-pain/ . Esto sugiere que el costo hundido, no el precio por visita, mueve la asistencia, y que el efecto se desgasta.
- Lambrecht y Skiera (2006): sesgo hacia tarifa plana más frecuente y persistente que el sesgo hacia pago por uso; la tarifa plana no aumenta churn, mientras el sesgo hacia pago por uso "largely increases churn so that in the long run, the additional short-term profit is offset by higher churn". El contexto del estudio es internet, no gimnasios. Fuente **[SECUNDARIO]**: https://www.anderson.ucla.edu/documents/areas/fac/marketing/paying_too_much.pdf

**En contra / matices:**
- DellaVigna y Malmendier (AER 2006), 7.752 socios de 3 gimnasios durante 3 años: los de cuota mensual de más de $70 iban 4,3 veces al mes, pagando más de $17 por visita cuando existía un pase de 10 visitas a $10; perdían unos $600 en promedio. Además los de contrato mensual tenían 17% más probabilidad de seguir inscriptos pasado el año que los de contrato anual, y documentan demoras en cancelar. Lectura: la cuota fija NO produce asistencia alta (baja asistencia, pagan de más), y buena parte de la retención viene de inercia, no de uso. Para un esquema de créditos eso implica que parte del ingreso actual puede ser "breakage" por inercia. Fuente: https://eml.berkeley.edu/~ulrike/Papers/gym.pdf
- Acland y Levy (2015): un incentivo que baja el costo efectivo de ir produjo +0,188 visitas/semana después de terminar el incentivo (hábito), pero el efecto "appears to largely decay during the semester break". Los sujetos sobrepredicen su asistencia futura. Fuente: https://personal.lse.ac.uk/levymr/papers/AclandLevy.pdf . Relevancia: baja de precio por visita puede crear hábito, pero decae.
- Shu y Gneezy (JMR 2010, vía resumen **[SECUNDARIO]**): con vales de café, los de 2 meses se canjeaban menos que los de 3 semanas. Sugiere que el vencimiento corto sube el canje (menos breakage) pero hay que sopesar la queja del usuario. Fuente: https://econbiz.de/Record/procrastination-of-enjoyable-experiences-shu-suzanne/10008666363

Veredicto: la hipótesis "pagar por uso reduce uso" no está demostrada en gimnasios con datos de antes/después; la evidencia sólida (DellaVigna) trata de elección de contrato y sobreestimación, no del efecto de pasar a créditos sobre la asistencia.

### (b) Reglas de Apple y Google

**Apple, App Review Guidelines** (texto leído hoy de https://developer.apple.com/app-store/review/guidelines/):
- **3.1.3(e) Goods and Services Outside of the App:** "If your app enables people to purchase physical goods or services that will be consumed outside of the app, you must use purchase methods other than in-app purchase to collect those payments, such as Apple Pay or traditional credit card entry." Es el texto que habilita (y exige) cobrar clases presenciales fuera de IAP.
- **3.1.1 In-App Purchase:** exige IAP para desbloquear "features or functionality", e incluye "in-game currencies" y "subscriptions". También: "Any credits or in-game currencies purchased via in-app purchase may not expire" y "Digital gift cards, certificates, vouchers, and coupons which can be redeemed for digital goods or services can only be sold in your app using in-app purchase."
- **3.1.3(d) Person-to-Person Services:** servicios 1 a 1 (ej. entrenamiento personal) pueden usar otro método de pago; "One-to-few and one-to-many real-time services must use in-app purchase." Ojo: una clase grupal presencial no es "real-time service en la app", queda en (e), pero esta línea es un riesgo de interpretación para clases virtuales/en vivo.
- Advertencia: ninguna cláusula habla de "créditos que se canjean por servicios físicos". Lo razonable es que valgan como cobro de un servicio físico (3.1.3(e)), con riesgo si los créditos también compran contenido digital (video bajo demanda, etc.): ahí aplica 3.1.1. Cómo lo trata App Review en la práctica: **NO VERIFICADO**. Enlaces externos de compra: en la tienda de EE.UU. están permitidos sin entitlement (3.1.1(a) y 3.1.3).
- Si por algún motivo se vendieran vía IAP, los créditos "may not expire" — incompatible con vencimiento.

**Google Play, Payments policy** (https://support.google.com/googleplay/android-developer/answer/9858738):
- Regla general: apps que cobran por funciones, contenido digital, "Items (such as virtual currencies ...)" y "subscription services (such as fitness ...)" deben usar Play Billing.
- Excepción: "Google Play's billing system must not be used in cases where: payment is primarily ... for the purchase of physical services (such as transportation services, cleaning services, airfare, gym memberships, food delivery, tickets for live events)".
- Advertencia: la palabra "primarily" deja zona gris si los créditos incluyen contenido digital. La numeración exacta de los ítems no salió clara en mi extracción: el texto está en el ítem 3 de la política de Pagos según la lectura; verificar la numeración en la página.

### (c) Normas de consumo sobre vencimiento de créditos o saldos prepagos

- **Argentina:** no encontré una norma o fuente oficial específica sobre vencimiento de créditos/bonos de clases. Lo encontrado es analogía: el art. 37 de la Ley 24.240 (cláusulas abusivas) y fallos que consideran abusiva la cláusula de un gimnasio que permitía modificar la cuota (Gimnasios Argentinos S.A. c/ DNCI, vía https://aldiaargentina.microjuris.com/2016/05/04/se-multa-a-un-gimnasio-por-cobrar-una-cuota-superior-a-la-convenida-en-violacion-a-la-ley-de-defensa-del-consumidor/ , **[SECUNDARIO]**). Res. 316/2018 (botón de baja), con anexo reemplazado por la Res. 271/2020 que incluiría "suscripción a clubes y/o gimnasios": https://www.argentina.gob.ar/normativa/nacional/norma-310734/texto (**NO VERIFICADO** el anexo vigente hoy). **Pendiente de consulta legal.**
- **España:** no encontré norma o sentencia sobre caducidad de bonos de gimnasio. Aparecen el RDL 1/2007 (TRLGDCU), arts. 82 y 87 (cláusulas abusivas y penalizaciones desproporcionadas) citados en reclamaciones de OCU (https://www.ocu.org/reclamar/lista-reclamaciones-publicas/cancelaci-C3-B3n-con-penalizaci-C3-B3n/83c01da2992d70c140 , **[SECUNDARIO]**), y una reclamación de usuario sobre bonos que caducan al mes. **Pendiente de consulta legal.**
- Analogía EE.UU. (no aplica a Argentina/España): Blackburn v. ClassPass alega que créditos prepagos equivalen a gift cards que no pueden vencer en menos de 5 años (arriba).

---

## 5. Tabla comparativa de reglas

| Aspecto | ClassPass (créditos) | Mindbody Dynamic Pricing | ClassPass off-peak ilimitado (gimnasios) | PureGym Off Peak [SEC.] | Solidcore off-peak [SEC.] |
|---|---|---|---|---|---|
| Unidad de precio | Créditos | Dinero (drop-in) | 0 créditos en horario valle + créditos para pico | Cuota mensual menor | Dinero (pack y clase suelta off-peak) |
| Quién fija | Algoritmo SmartRate dentro de un piso confidencial del estudio | Mindbody "sole discretion" dentro de min/max del dueño | Cada gimnasio define su pico/valle | Cada gimnasio (varía) | Cada estudio |
| Variables | Hora, popularidad, cercanía, ubicación, equipo, promos, precio directo | Asistencia pasada, hora, día, plazas libres | Franja horaria fija publicada (pico 16-19:59 L-V, 9-12:59 S-D, como regla general) | Franja del gimnasio | Franja del estudio |
| Franja fija o cambia sola | Cambia sola, a diario | Cambia sola | Fija por gimnasio (puede cambiarla) | Fija | Fija |
| Precio fijo tras reservar | NO VERIFICADO | NO VERIFICADO | n/a (0 créditos) | n/a | n/a |
| Vencimiento | Ciclo; rollover solo comprado, tope = plan siguiente (mín. 10); se pierde al cancelar | n/a (drop-in) | Créditos del plan siguen la regla estándar | n/a | Packs con vencimiento (no leído) |
| Cancelación tardía | 12 h, créditos vuelven y se cobra multa en dinero | No documentado | Sin multa por defecto en gimnasio | NO VERIFICADO | NO VERIFICADO (nuevos clientes "subject to late cancellation fees") |
| Datos de efecto | +14% ocupación, +20% pagos, 2x nuevos (2024, correlacional, empresa) | Ninguno cuantificado | Ninguno | Ninguno | Ninguno |
| Quejas principales | "Misma clase cuesta más", pérdida de créditos al cancelar, multas, falta de transparencia (estudios) | Sin quejas halladas | Sin datos | Sin datos | Sin datos |

---

## 6. Lo que busqué y NO encontré

1. Estudio académico o experimento de campo sobre precios pico/valle en gimnasios o clases grupales que mida el desplazamiento de demanda. (Solo cifras de vendors.)
2. Cuánto tiempo antes queda fijo el precio en créditos de una clase ya reservada en ClassPass.
3. Tarifario real de créditos por franja de ClassPass (no se publica); precios de planes hoy.
4. Datos de ClassPass sobre asistencia o retención antes/después del paso de ilimitado a créditos.
5. Cadena de clases grupales con créditos propios y menor costo en créditos para clases valle con reglas escritas (ni Argentina ni España).
6. Documentación oficial de precio dinámico en Mariana Tek, Glofox, Momence, Wodify, Hapana.
7. Comisión de Mindbody por reservas con precio dinámico (los términos no la dicen).
8. Reddit (bloqueado en el único intento permitido); por eso las quejas son de Trustpilot, Twitter vía prensa y un agregador.
9. Estado actual del litigio Blackburn v. ClassPass.
10. Norma o sentencia específica sobre vencimiento de créditos/bonos de gimnasio en Argentina y España.
11. Texto renderizado de las páginas de PureGym y Solidcore (solo resúmenes de buscador).
12. Cómo trata App Review/Play un wallet de créditos para servicios físicos en la práctica.
13. Fecha de la entrevista de Zach Apter (VP de Pricing de ClassPass).

---

## 7. Las 5 afirmaciones de las que estoy menos seguro

1. Que los números de Solidcore (off-peak single $39, off-peak 10-pack $35 vs 10-pack $41 en Grand Central) son correctos: vienen de un resumen de buscador, y las páginas renderizadas no mostraban precios al leerlas.
2. Que PureGym Off Peak funciona como describí (hasta 8 días de reserva de clases, desde £17.99): tampoco pude leer el texto renderizado.
3. Que ClassPass "no personaliza" el precio por frecuencia en un estudio: es declaración de la empresa, contradicha en espíritu por el test de 2017, por las promos "depending on how often a customer has visited" del propio HC, y por testimonios de usuarios; no hay forma de auditarlo desde afuera.
4. Que la fecha de la entrevista del VP de Pricing sea de 2018-2019 y que sus ideas sigan vigentes: no hay fecha en la nota; el snapshot es de 2025.
5. Que Google exceptúa créditos que se canjean solo por clases físicas, y que Apple los acepta bajo 3.1.3(e): ambos textos nombran servicios físicos, pero ninguno habla de "créditos" como moneda intermedia; es interpretación mía.
