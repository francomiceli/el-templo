# Decisiones del milestone Comunidad 2

Tomadas por Franco el 2026-11-26, en una sesión de decisiones sobre el `BRIEF.md`. Las citas son sus palabras. Falta validarlas con Matías (ver "Pendiente con Matías").

## Alcance y orden

- **D-01. Orden.** Comunidad va primero: "me gustaría ir sí o sí con algunas cosas de comunidad primero, como los eventos". "Tu primer mes en el Templo" queda como milestone siguiente.
- **D-13. Tickets y precio por horario: no se construye por ahora.** Recomendación de Claude a partir de los datos (ocupación del 40 %, 7 de 281 horarios sobre el 80 %); Franco no la objetó.
- **D-14. Wrapped 2026:** "podemos dejarlo de lado por este año".

## Aura y asistencia

- **D-02. La asistencia con QR y la marcada a mano valen igual.** "No importa lo de asistencia a mano vs QR por ahora, que valgan igual". No se registra quién la marcó ni por qué. Revoca lo acordado en la reunión del 25/11 (restar Aura si la marca el profe).
- **D-04. Reglamento para el Aura que regalan los profes: sí.** El tope y la forma del aviso se definen en el discuss de la 218. **Resultado del discuss (2026-11-26): sin tope ni bloqueo.** "No poner límites pero que haya un aviso de que están dando muchos puntos de aura pasado los 3 por sesión". El aviso es para el profe: "puede ser un pop up que salga cuando quiere dar el 4to regalo de la clase". Puede seguir y gerencia lo ve.
- **D-05. Cerrar en el servidor el descuento por Aura viejo.** Hoy está apagado solo en la pantalla del admin.
- **D-11. Premios (club de los constantes, descuento a los primeros): ninguno por ahora.** Niveles en el perfil: no entran.

## Visibilidad

- **D-03. Quien se oculta sigue sumando Aura en privado.** "Así como no aparece en la lista de reservas, tiene que haber una especie de toggle maestro y/o por partes, que le permita mostrarse o no en los distintos registros". Revoca lo dicho en la reunión (quien no participa no acumula).
- **D-08. Barcelona: en el ranking aparecen solo quienes eligieron mostrarse.** Se mantiene la regla actual (ocultos por defecto) y se los invita con un aviso en la app.
- **D-16. Consentimiento explícito de todos los alumnos, con un pop-up que es obligatorio responder (2026-11-27).** Franco: "Tal vez podemos agregar un pop up obligatorio para todos, informando una especie de consentimiento a aceptar". Lo pensó como hotfix y eligió meterlo en el milestone: "fijate de encastrarlo bien en el milestone de comunidad 2".
  - Obligatorio **responder**, no aceptar: dos botones del mismo tamaño, "Mostrarme" y "Prefiero no aparecer", y con cualquiera de los dos se sigue usando la app. En Europa el consentimiento no vale si la app no deja seguir sin aceptarlo (RGPD art. 7.4). Aclara que se cambia cuando quiera desde Perfil y que el Aura se suma igual (D-03).
  - Se guarda qué eligió, cuándo y qué versión del texto vio. Si cambia el texto, se vuelve a preguntar.
  - Mientras no responda (app vieja o no la abrió) sigue la regla por defecto de VIS-04: adultos de Argentina visibles, España y menores ocultos. Franco eligió esto (opción A) frente a ocultar a todos hasta que respondan, para que las listas no se vacíen mientras la gente actualiza la app.
  - Va en una fase propia, la **219.1** (decidido el 2026-11-27: "donde consideres pertinente"), antes de la 220, y sale en el mismo build. Reemplaza tres cosas: la invitación de Barcelona (COM-06), la repregunta del Olimpo a los de España que ya se mostraban (218 D-10) y la novedad de lanzamiento para Argentina.
  - Motivo: en Argentina la comunidad se encendió el 2026-11-19 con aviso y opción de ocultarse, sin consentimiento expreso (Ley 25.326 art. 5). Se muestra nombre, inicial del apellido y foto si la subió.
  - Franco, después de ver la medición de prod: "más allá de que alcance o no alcance con lo que hay, vamos a crear un pop up con esta información importante para el consentimiento". La 219.1 incluye además cerrar los huecos donde un alumno oculto igual se ve (referidos, reportar foto, encuentros entre países, foto de ficha), porque si no el "no" del pop-up sería falso.
  - Medición de prod (2026-11-27): 777 adultos activos de Argentina nunca eligieron (171 vieron el aviso); en España 20 eligieron mostrarse; 2 fotos de ficha se muestran sin que el alumno las haya subido.
  - **Actualización 2026-11-27, después del informe legal** (`research/consentimiento-219.1-legal-mapa-medicion.md`). Franco: "C; y que no sea una decisión por cosa, se responde con un botón grande abajo si acepta o no".
    - **Fecha de corte (opción C, reemplaza la A).** Quien no respondió sigue con la regla por defecto (adultos de AR visibles) durante un plazo fijo desde el lanzamiento (a definir en el discuss; se propuso 30 días). Al vencer, los que no respondieron pasan solos a ocultos. Así el período sin consentimiento expreso tiene un final conocido y las listas no se vacían de golpe.
    - **Una sola decisión para todo** (quiénes van, Olimpo, encuentros, regalos, foto), no una por cosa. El informe recomendaba separar por finalidad (RGPD considerando 43, EDPB 05/2020 paras 42-44). Lo que lo compensa: los interruptores por partes de la 218 siguen en Perfil, y el pop-up lo dice.
    - **Botones:** se responde abajo, con botones grandes. Interpretación de Claude, a confirmar con el sketch: "Acepto" y "No acepto" del mismo tamaño. Si uno se viera más chico o apagado, sería el patrón engañoso que señala la EDPB 03/2022.
  - **Cerrado en el discuss de la 219.1 (2026-11-30)**, detalle en `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-CONTEXT.md`:
    - El pop-up cubre todo (nombre de pila, inicial, foto y Aura) en un texto corto. Franco: "no puede ser algo así tan largo como un términos y condiciones". Sin reglas de convivencia.
    - Botones "Acepto" y "No acepto". "Acepto" prende todo, Olimpo incluido. Se saca la frase "Tu Aura se suma igual" del pop-up (la regla de D-03 no cambia).
    - Fecha de corte: 30 días desde que la app está publicada.
    - Menores de 18: no se les pregunta y quedan ocultos siempre. Los 5 de Argentina que se mostraban pasan a ocultos.
    - Foto de ficha: se muestra solo si el alumno tocó "Acepto" y no subió una propia.
    - Quien no acepta no ve quiénes van ni el Olimpo (se mantiene 218 D-03), y el pop-up lo avisa en una línea.
    - La política de privacidad de la web se actualiza en la fase, con la parte de España. El responsable se identifica con los datos conocidos (El Templo, Av. Diagonal 368, Barcelona, mail de contacto); la razón social y el NIF se agregan cuando estén y no frenan el build. Barcelona ve el mismo pop-up que el resto.
    - Los que ya habían elegido mostrarse (23 adultos) quedan prendidos aunque no respondan: el corte no los oculta. Franco: "deben quedar prendidos, no ocultos".
    - No hay revisión legal del texto. Franco: "no podemos revisar el texto".

## Barra de abajo y pestaña Comunidad

- **D-06. Guía y Planes se condensan en un mismo espacio.** "Que el botón de eso esté donde hoy está Planes, y que Comunidad ocupe el lugar de Guía". "Hoy lo que se conoce como Guía tiene dos cards, tendría una tercera con los planes ahora". "Hay que pensar el nombre de esta sección". "Hacer buenos sketch".
- **D-07. Ranking de la primera versión, muy acotado.** "Simplemente una lista de los que más Aura sumaron esta semana (ves solo tu sucursal si tenés un plan de una sucursal, ves todas si tenés de todos y ves el general)".
- **D-09. Eventos en dos lugares.** "El próximo evento más cercano tiene que mostrarse en Mi Templo (mostrando cuántos asisten, etc.) pero al mismo tiempo todos los eventos deben poder verse en Comunidad". Cómo se mezclan ranking y eventos dentro de la pestaña queda para el sketch.

## Hitos y racha

- **D-10. Hitos de clases y racha por semanas: "pasémoslo para el futuro".**

## Accionables para el profe

- **D-12. Es una lista de accionables, no una lista de alumnos.** "Antes que ser una lista de alumnos, tiene que ser una lista de accionables, y los alumnos caen dentro de uno o más grupos de accionables".
  - **Sesiones de prueba:** "ver para qué están, no insistir con que cumplan la sesión como todos sino que puedan mostrar para qué están, su fuerza, hacerles ejercicios específicos; todavía hay cosas que tienen que definir y entender de su cuerpo antes de sumarse a la dinámica de bloques general".
  - **Nuevos (primer mes de membresía):** "estar encima, asegurarse que entiendan bien la mecánica de trabajo".
  - **Con alguna lesión o registro negativo.**
  - **Vuelve tras ausencia** y **cumpleaños o aniversario hoy:** elegidos por Franco entre las opciones propuestas. El hito de clases se suma cuando existan los hitos (D-10).
  - No entran en la primera versión: "nuevo que no apareció" y "plan por vencer".
  - "Para definir los tipos de grupos hay que discutir en profundidad", con investigación de buenas prácticas en fitness, salud y wellness (`research/accionables-profes-buenas-practicas.md`).
  - Va dentro de este milestone, como fase propia del lado del admin.

## Nombres

- **D-15. Los nombres que ve el alumno usan las palabras de El Templo.** "Tengo un problema con la palabra 'ranking' en general, me parece muy genérica y hasta contraproducente, y de alguna manera en todo este milestone no estamos usando nada de las palabras del templo que tienen un sentido dentro de la narrativa". Decidido en el discuss de la 218 (2026-11-26):
  - La pestaña de comunidad se llama **Ágora**.
  - La lista de quienes más Aura sumaron en la semana se llama **Olimpo**. No se usa "ranking" en nada que vea el alumno.
  - **Sesión y clase:** primero dijo "regularizar en sesión" y después "dejá lo de clase y sesión como está hasta ahora". Lectura de Claude: no se barren los textos de la app ni los de estos documentos, que siguen mezclando las dos palabras. No entra ninguna tarea de reemplazo en el milestone.
  - Los eventos se llaman **encuentros**. "Podría ser encuentros por ahora o buscar una palabra griega"; vistas Panegiria, Agón y Simposio, quedó "encuentros también".
  - La sección que junta Guía, músculos y Planes se llama **Oráculo** ("Oráculo está bien"). "Tu camino" quedó descartado ("no sirve"). Cierra el nombre pendiente de D-06. La barra de abajo queda: Mi Templo, Ágora, Entrenar, Reservas, Oráculo.
  - Fuentes de vocabulario: `.docs/brand-landing/spec*.md` (reglas de la landing) y `.docs/brand-landing/agora-prd.md` (documento Ágora de 2025, solo como fuente de palabras, no de alcance), en el checkout principal.
  - Los identificadores internos (COM-, EVT-, nombres de tablas y rutas) no cambian. Las pantallas del admin quedan fuera de esta regla (interpretación de Claude, sin confirmar).
  - Aviso: "Olimpo" se cruza con "Olympic", el escalón más alto de los niveles del documento Ágora, si algún día se hacen los niveles (D-11).

## Corte del milestone (2026-12-01)

- **D-18. La fase 222 (accionables para el profe) sale de este milestone.** Franco: "dejemos la 222 para luego de terminar este milestone, necesitamos buildear a tiendas todo lo demás antes". El milestone se cierra con las fases 218, 219, 219.1, 220, 220.1 y 221, que salen juntas a las tiendas. La 222 queda como lo primero de lo que sigue, con D-12 y su investigación tal como están.
- **Cerrado el discuss de la 220.1 (2026-12-01)**, detalle en `.planning/phases/220.1-aura-que-invita/220.1-CONTEXT.md`: el regalo de alumno vale 2 y quien regala suma 1; se saca el tope de 2 regalos recibidos por semana; el fondo de "Asisto" muestra el Aura real de cada encuentro (el valor por defecto sigue en 1); el "+5" de la foto va en Mi Templo y en Perfil; el diseño lo elige Claude y se ajusta en la prueba.

## Aura que invita (sumado el 2026-11-30)

- **D-17. Dos pedidos de Franco sumados al milestone mientras se ejecutaba la fase 220.** Franco: "agrego 2 cosas a este milestone, sé que está fuera de contexto pero agregalo donde quepa". Van en una fase propia, la **220.1**, antes de la 221 porque cambian cuánta Aura se suma por semana y eso mueve el Olimpo.
  - **Regalar Aura entre alumnos.** Franco: "Tipo si da 3 puntos me da un punto a mí por subírsela a alguien -> hoy los alumnos pueden dar aura, que puedan dar 2 puntos cuando dan, y sumen 1 punto al dar". Queda: el regalo de un alumno vale **2** (hoy 1, fase 215 D-10) y quien regala suma **1** por regalar (hoy no suma nada, fase 215 D-09). En la primera frase dijo "3" y en la segunda "2": se toma el 2, a confirmar en el discuss.
  - **Encuentros en Mi Templo.** Franco: "al ver eventos en mi templo, la sección del botón que marca que uno va a asistir tiene que tener como de fondo un +5 de aura, invitando a tocar el botón ya que suma aura eso". Queda: la zona del botón "Asisto" de la tarjeta del encuentro muestra de fondo el Aura que suma anotarse.
  - **La foto de perfil (sumado el 2026-12-01, mientras se discutía la 221).** Franco: "así como el botón tipo asistiré tiene como fondo un +5 de aura para llamar la atención, lo mismo en la zona de la foto para los que aún no hayan cargado su foto". Dijo "incluir en esta fase" hablando de la 221; Claude lo puso en la 220.1 porque es el mismo recurso visual que el de "Asisto" y comparte su sketch. Queda como AUR-04. Acá el "+5" es exacto: la primera foto aprobada suma 5 de Aura (`AURA_AMOUNTS.profilePhoto`), y hoy solo lo dice una línea dentro de la hoja para subir la foto. A cerrar en el discuss: en qué lugares va (el círculo de la foto en Mi Templo, en la barra de arriba, en Perfil), y qué se ve mientras la foto está subida pero sin aprobar.
  - Cómo está hoy (relevado en el código el 2026-11-30):
    - Un alumno regala 1 punto, una vez por cada clase a la que asistió, hasta el fin del día siguiente, y cada persona recibe como mucho 2 regalos de alumnos por semana. El que regala no gana ni pierde nada. El profe regala 2 por defecto (lo fija cada gimnasio, de 1 a 10).
    - Anotarse a un encuentro ya suma Aura (219 D-16): el número lo fija gerencia para cada encuentro, **de 0 a 5, y por defecto es 1**. Se retira si el alumno se da de baja. La página del encuentro ya lo dice debajo del botón ("Sumás ✦ N de Aura al anotarte"); la tarjeta de Mi Templo no muestra nada de Aura.
  - **A cerrar en el discuss de la 220.1** (no están decididas):
    1. El "+5": hoy un encuentro da 1 salvo que gerencia lo cambie. ¿La tarjeta muestra el número real de cada encuentro (recomendado: nunca promete de más), o todos los encuentros pasan a dar 5? Si el encuentro da 0, no se muestra nada.
    2. ¿El punto de quien regala se retira si el regalo se anula? ¿Cuenta para el Olimpo? ¿Tiene tope? (hoy el tope natural es un regalo por clase asistida).
    3. ¿Sigue el tope de 2 regalos de alumnos por persona por semana, ahora que cada uno vale 2?
    4. Con el regalo de alumno en 2 queda igual que el del profe por defecto (2). ¿El del profe sube o queda?
    5. Qué ve quien regala al sumar su punto (hoy la celebración de Mi Templo muestra el Aura recibida, no la que uno gana por dar).
    6. El dorado es solo para Aura (219 UI-SPEC): el "+N" de fondo es uno de esos usos. Lleva sketch.
  - Aviso de Claude: en una semana un alumno con plan de 2 clases suma unos 10 puntos de clases. Con el regalo en 2 y un punto por dar, regalar y recibir pesa más en el Olimpo que hoy. Es coherente con lo que Franco busca (que den Aura), pero conviene decidirlo antes de la regla de desempate de la 221.

## Avisos de Claude que Franco escuchó y dejó como están

- El ranking semanal por Aura favorece a los planes grandes: con plan de 2 clases por semana se suman unos 10 puntos de clases por semana, contra unos 30 de quien viene todos los días. Se mide desde el primer día en vez de resolverlo ahora.
- Va a haber muchos empates, así que la 221 necesita una regla de desempate escrita.
- Con ese techo, un regalo de 2 puntos de un profe decide puestos. Por eso D-04 va antes que el ranking.

## Pendiente con Matías

1. Validar los tres cambios respecto de la reunión del 25/11: no se resta Aura (D-02), quien se oculta sigue sumando (D-03), y no hay descuento a los primeros por ahora (D-11).
2. Mirar aparte la ocupación del 40 % y el plan de 6 clases por semana, que se usa al 41 %.
3. Con los profes: el texto de cada accionable y el aviso del cuarto regalo de Aura por sesión.
4. Validar que el Aura de los profes quede sin tope, solo con aviso (D-04). En la reunión había quedado "reglas de Aura para profes" como próximo paso.

## Anotado para no perder (sin decidir)

Franco, 2026-11-26, mientras se hacían los sketches de la 219: "algo que está descolgado de todo esto pero no me quiero olvidar de sumar". Título suyo: "Condiciones aura". No es una decisión todavía y ninguna fase lo tiene en su alcance.

1. **Venir sin reservar resta Aura.** "Si venís sin reservar perdés aura. Se identifica porque el profe te hizo la reserva a mano".
2. **La asistencia por QR da Aura; la que carga el profe no da o resta.** "Si escaneás el QR para asistencia te da aura venir, si el profe te carga la asistencia no te da aura o te resta".
3. **Olimpo de sedes.** "Que los rankings también sean de la sede que más aura juntó por ejemplo, que al momento de discutir rankings, sean de sedes además de personales".

Notas de Claude para cuando se discuta:

- Los puntos 1 y 2 **reabren D-02** ("que valgan igual", sin registrar quién la marcó) y vuelven a lo acordado en la reunión del 25/11. También tocan la regla general del milestone "premiar, no restar", que hoy tiene una sola excepción (219 D-17, el Aura de "Asisto" que se retira al darse de baja). Hasta que Franco lo confirme, D-02 sigue vigente y la 218 ya ejecutada no cambia.
- Para aplicar 1 y 2 hace falta guardar quién creó la reserva (alumno o profe) y cómo se marcó la asistencia (QR o a mano). Hoy D-02 dice que no se registra. Falta definir: si es "no suma" o "resta", cuánto, y qué pasa cuando el QR falla o el alumno no tiene el celular (casos donde el profe marca a mano sin culpa del alumno).
- El punto 3 va al discuss de la fase 221 (Olimpo, COM-01 y COM-02), junto con la regla de desempate y con si el Aura de "Asisto" cuenta. A definir ahí: si se compara el total de la sede o el promedio por alumno (una sede con más alumnos junta más Aura), y cada cuánto.
- Los puntos 1 y 2 no tienen fase. Opciones: sumarlos a la 222 (accionables para profes, que ya toca la asistencia a mano), o una fase nueva de "reglas de Aura" después de validarlo con Matías (ver "Pendiente con Matías", punto 1).
