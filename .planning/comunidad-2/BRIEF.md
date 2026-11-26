# Roadmap: Comunidad, Tu primer mes y Tickets por horario

Fecha: 2026-11-26. Origen: reunión Franco y Matías del 2026-11-25.
Estado: **milestone creado el 26/11** como fases 218 a 222, en el worktree `et-comunidad-2` (rama `feat/comunidad-2`, sin push). Falta validarlo con Matías.

> **Este documento quedó como brief.** Las decisiones finales están en `.planning/comunidad-2/DECISIONES.md` de ese worktree. Cambios posteriores a lo que sigue: la asistencia con QR y la marcada a mano valen igual y no se registra el motivo; los hitos de clases y la racha por semanas pasan a futuro; el próximo evento se muestra en Mi Templo y todos en Comunidad; Guía y Planes se juntan en una sección de tres tarjetas con nombre a definir.

## 1. En una página

Decidido con Franco el 26/11 (detalle en la sección 10):

| Orden | Qué | Qué cambia | Riesgo |
|---|---|---|---|
| 1 | **Milestone: Comunidad 2** | Pestaña Comunidad con eventos y ranking semanal, hitos de clases, racha por semanas, y una lista de accionables para el profe | Medio |
| 2 | **Milestone: Tu primer mes en el Templo** | Un recorrido de 4 semanas con hitos tempranos | Bajo |
| — | **Tickets y precio por horario** | No se construye por ahora | — |
| — | **Wrapped 2026** | Se deja de lado este año | — |

Arreglos sueltos, sin esperar ningún milestone:

- **Reactivación por Aura alta**: sumar el Aura como condición a las audiencias de campañas. El alcance es chico: 124 inactivos con 100 de Aura o más.
- **Aura en la ficha del alumno** para el profe. Hoy solo la ve en el detalle de la clase.

Lo que mostraron los datos de producción:

1. **El primer mes es donde más se pierde.** De los alumnos nuevos que no vienen en su primera semana, solo el 16 % sigue a los 90 días. De los que vienen al menos una vez, entre el 47 % y el 58 %.
2. **La asistencia a mano es lo normal.** El 30 % de las asistencias se marca a mano (60 % en Barcelona) y 265 alumnos tuvieron todas sus asistencias de noviembre marcadas así.
3. **El ranking por Aura favorece a los planes grandes.** Con un plan de 2 clases por semana se llega a unos 45 puntos por mes, y para entrar al top 10 mensual de una sede hicieron falta entre 55 y 80.
4. **No hay horarios llenos.** La franja de 18 a 20 h está al 48 % y solo 7 de 281 horarios superan el 80 %.

## 2. De dónde sale esto

| Fuente | Qué es | Dónde está |
|---|---|---|
| Reunión 2026-11-25 | Notas de Gemini (resumen; la transcripción no está en el archivo) | `.docs/La reunión se inició a las 2026_11_25...docx` |
| Datos de producción | Consultas de solo lectura del 26/11, solo agregados | `.planning/research/comunidad-2026-11-26/consultas/` |
| Inventario del código | Qué existe hoy, sobre `origin/master` `1261aab33` | `.planning/research/comunidad-2026-11-26/inventario-*.md` |
| BIGG y Strava | Desarme con fuentes primarias | `.../teardown-bigg-strava.md` |
| Orangetheory, Wodify, SugarWOD | Ídem | `.../teardown-orangetheory-box.md` |
| ClassPass, Mindbody, horas valle | Ídem | `.../teardown-creditos-precio-horario.md` |
| Benchmark de mayo 2026 | Solo como lista de hipótesis | `.planning/research/COMMUNITY-BENCHMARK.md` |

Límites que hay que tener presentes:

- **Los datos muestran asociación, no causa.** Que quien viene más en su primer mes se quede más no prueba que hacerlo venir lo retenga.
- **Comunidad lleva una semana en la app.** Los números de regalos son de los primeros 7 días.
- **Nadie publica retención.** Ninguno de los seis productos revisados muestra evidencia de que sus mecánicas retengan.
- **BIGG es una caja cerrada.** Su app es solo para socios. Que no tenga ranking ni puntos es una ausencia en 286 reseñas y 25 notas de versión, no una comprobación.

## 3. Lo que dicen los datos de producción

Alumnos activos al 26/11: 921 (811 en Argentina, 110 en España).

### Aura

- **Reparto entre activos:** la mitad tiene 185 o menos. El décimo tiene 660, el puesto 50 tiene 550 y el primero 956.
- **Los de arriba vienen mucho hoy.** Los 50 primeros tuvieron entre 10 y 20 asistencias en los últimos 30 días; ninguno dejó de venir. El acumulado no está premiando a gente que ya no viene.
- **De dónde sale el Aura desde el 19/11:** 89 % de asistencias (8.820 puntos), después hitos de antigüedad (955), fotos (425) y regalos (385).
- **Ocultos:** solo 6 alumnos eligieron ocultarse. En España 97 de 110 siguen ocultos por defecto y 10 eligieron mostrarse. Hay 33 menores de 18.

### Regalos de Aura (primera semana)

- **Profes:** 153 regalos de 5 profes. Uno solo dio 116 (76 %), a 87 alumnos distintos en 4 días.
- **Peso real:** los regalos de profes fueron 306 puntos, el 3 % de todo el Aura de la semana.
- **Alumnos:** 77 regalos de 57 alumnos, sobre 745 que asistieron. Regaló el 8 %.
- **Motivo más elegido:** "buena energía", en profes y en alumnos.

### Asistencia con QR o a mano (noviembre)

| Sede | Marcadas a mano |
|---|---|
| Barcelona | 60 % |
| Jujuy | 40 % |
| Alberti | 39 % |
| Juan B. Justo | 31 % |
| Moreno | 29 % |
| Mario Bravo | 20 % |
| Constitución | 17 % |

- El total se mantiene cerca del 30 % desde junio.
- De 1.035 alumnos que asistieron en noviembre, 746 tuvieron al menos una asistencia a mano y 265 las tuvieron todas a mano.

### Ranking simulado

- **Mensual contra acumulado:** en cada sede, entre 3 y 6 de los 10 primeros de noviembre coinciden con los 10 primeros del acumulado. La mitad de los nombres se renueva.
- **Empates:** como casi todo el Aura sale de clases de 5 puntos, hay 14 alumnos con exactamente 80 y 7 con 90.
- **Techo por plan:** los activos se reparten en 323 con plan de 2 por semana, 275 con plan de 6 y 302 sin tope. El alumno del medio ganó 30 puntos en noviembre.

### Hitos y rachas

- **Hay asistencias registradas desde el 18/03/2026.** El que más tiene llegó a 177 clases y 53 alumnos pasaron las 100.
- **Racha por semanas (simulada):** 65 alumnos llevan 24 semanas seguidas o más viniendo al menos una vez, y 131 llevan entre 12 y 23.
- **La racha actual casi no existe:** pagó su premio 4 veces en toda la historia, a 3 personas.

### Alumnos nuevos (474 que empezaron entre mayo y agosto)

| Clases en los primeros 28 días | Alumnos | Siguen al día 90 |
|---|---|---|
| Ninguna | 66 | 5 % |
| 1 a 3 | 95 | 21 % |
| 4 a 7 | 200 | 53 % |
| 8 a 11 | 86 | 69 % |
| 12 o más | 27 | 78 % |

- **Primera semana:** 109 nuevos (23 %) no vinieron ni una vez en sus primeros 7 días; de ellos sigue el 16 %.
- **Permanencia general:** entre el 38 % y el 51 % sigue al día 90, según el mes de ingreso.
- **Plan de entrada:** 7 de cada 10 nuevos empiezan con el plan de 30 días y 2 clases por semana.

### Ocupación y uso de planes (4 semanas, 26/10 al 22/11)

| Franja | Horarios | Ocupación por asistencia |
|---|---|---|
| 6 a 8 h | 73 | 34 % |
| 9 a 11 h | 68 | 31 % |
| 16 a 17 h | 35 | 49 % |
| 18 a 20 h | 105 | 48 % |

- **En total:** 281 horarios de clases regulares, 40 % de ocupación. En promedio asisten 6 o 7 personas a clases con cupo de 16.
- **Por sede:** Constitución 59 %, Mario Bravo 45 %, Jujuy 41 %, y el resto entre 32 % y 37 %.
- **Casi nada se llena:** 7 horarios superan el 80 % y solo 3 tuvieron lista de espera en cuatro semanas.
- **Detalle menor:** la sede inactiva con código PARK conserva 43 horarios marcados como activos. No afecta estas cifras.
- **Uso del plan:** quienes pagan 6 clases por semana usan el 41 % de lo que pagan. Quienes pagan 2 usan el 69 %.

## 4. Lo que pidió la reunión y lo que ya existe

| Pedido de la reunión | Hoy | Nota |
|---|---|---|
| Profe ve el Aura del alumno | **Existe** desde el 25/11 | En el detalle de la clase. Falta en la ficha |
| Aura extra por especiales y verticales | **Existe** desde el 25/11 | Toda especial vale 10, editable por actividad |
| Ranking público | No existe | La fase 214 lo había dejado afuera el 17/11 |
| Filtros por ciudad y país | No existe | "Ciudad" hoy solo separa Mar del Plata de Barcelona |
| Niveles y rangos en el perfil | No existe | Lo más parecido es el sello de antigüedad |
| Penalizar asistencia marcada por el profe | Dato insuficiente | Se guarda "manual", pero no quién marcó ni por qué |
| Penalizar reserva no cancelada | Dato desde el 25/11 | La falta ya descuenta una clase del plan |
| Lista de "no participo" | A medias | Existe "ocultarme de las listas", que activa el alumno. El staff no puede y no excluye de un ranking |
| Reglamento del Aura de profes | A medias | Sin tope. Ya hay conteo por profe y semana |
| Descuento al top 10 | No existe | El descuento por Aura viejo está apagado solo en la pantalla |
| Eventos puntuales | A medias | No existe "evento". Una especial es un horario semanal que se corta a mano, sin domingo |
| Tu primer mes | Casi vacío | El encabezado ya lo dice, el profe ve la etiqueta "nuevo" y hay una Guía de 7 historias. El primer premio de Aura llega a los 3 meses |
| Reactivación por Aura alta | No existe | Ninguna audiencia de campañas usa Aura |
| Membresías como créditos (Aurum) | No existe | Los planes tienen un saldo de clases por período, pero toda clase vale 1 |

Dos hallazgos del inventario que no estaban en la reunión:

- **La racha actual cuenta sesiones hechas en la app, no clases a las que fuiste.**
- **La app no vende nada.** Todo plan lo asigna el staff desde el admin y no hay pasarela de pago.

## 5. Lo que enseñan los otros

**Penalizaciones.** BIGG, Wodify, Orangetheory y ClassPass castigan la falta con la pérdida de la clase o con una multa en dinero. Ninguno resta puntos ni estatus.

**Ranking.** Los que lo sostienen usan ventanas cortas y grupos chicos:

- Strava reinicia el ranking de cada club el domingo y muestra el top 10 más tu puesto.
- Strava premia la constancia con "Local Legend": quien más veces hizo un tramo en 90 días. Tiene salida explícita.
- Strava empareja a cada persona con uno o dos conocidos de nivel parecido.
- Strava deja a los menores de 18 fuera de todo ranking.
- SugarWOD permite aparecer con iniciales y sin foto.

**Estatus para todos.** Lo más repetido no es el ranking sino el hito:

- Wodify lanzó este mes hitos por cantidad de clases, con crédito retroactivo, insignia en la foto por dos días y un aviso al profe en el detalle de la clase.
- Boxes de CrossFit dan una remera a las 100 clases y tienen un "club de los constantes": todos los que llegan a 20 clases en el mes entran a un sorteo.
- Orangetheory arma desafíos cortos con meta alcanzable (4 clases de 8 en una semana) y premio chico para todos los que llegan.
- Wodify y Strava llevan la racha por semanas.

**Primer mes.** BIGG asigna un coach desde la primera clase. Wodify trae una secuencia automática de 28 días y una lista de socios en riesgo con el motivo.

**Lo que salió mal.**

- Strava pasó a pago los rankings, los desafíos grupales y el resumen anual. Lo que más enojó fue perder lo que se usaba para jugar con amigos.
- Wodify mostró cumpleaños por defecto y lo acusaron de no pensar en la privacidad.
- Orangetheory cuenta mal los hitos y hay quejas por eso.

**Créditos y precio por horario.**

- No apareció ninguna cadena de clases con créditos propios donde el horario vacío cueste menos.
- Lo más cercano es en dinero: membresías valle, y un "ilimitado fuera de hora pico" de ClassPass con franjas fijas y publicadas.
- El precio que cambia solo genera desconfianza.
- El vencimiento de créditos es el punto legal delicado.
- Quien paga cuota fija suele usar menos de lo que paga (estudio de 7.752 socios). Los datos propios dicen lo mismo.

## 6. Reglas de diseño que salen de ahí

1. **Estatus para todos antes que ranking para pocos.**
2. **Premiar, no restar.** El castigo por faltar ya existe: se pierde la clase.
3. **Ventana corta, grupo chico y comparación pareja.** Mensual, por sede y entre alumnos con el mismo plan.
4. **La salida va antes que la exposición.**
5. **Lo que se publica no se retira.**
6. **Reglas fijas y publicadas.**
7. **No sumarle trabajo manual al profe.**

## 7. Milestone 1. Comunidad 2

Objetivo: que la comunidad tenga un lugar propio en la app, que venir seguido se vea y se celebre, y que el profe sepa a quién atender en cada clase.

### Fase 1. Cimientos (casi invisible para el alumno)

- **Registrar quién marca una asistencia a mano y por qué** (olvidó el QR, vino sin reserva, visita). No se toca el Aura: la decisión se toma con ese dato.
- **Visibilidad por partes.** Un interruptor general y uno por cada registro: lista de anotados, ranking, hitos públicos. Quien se oculta sigue sumando Aura y viendo la suya.
- **Reglamento y aviso para el Aura de profes.** En un ranking semanal pesa más que antes: con una clase de 5 puntos por día, un regalo de 2 puntos decide entre empatados.
- **Cerrar el descuento por Aura viejo en el servidor.**

### Fase 2. Barra de abajo

- **Guía y Planes pasan a un mismo espacio**, con su botón donde hoy está Planes.
- **Comunidad ocupa el lugar de Guía.**
- Queda: Mi Templo, Comunidad, Entrenar, Reservas, y el espacio que junta Guía y Planes.

### Fase 3. Pestaña Comunidad, primera versión

- **Ranking semanal acotado**: la lista de quienes más Aura sumaron esta semana.
- **Qué ve cada uno:** su sede si su plan es de una sola sede; todas las sedes si su plan es de todas; y el general.
- **Barcelona:** aparecen solo quienes eligieron mostrarse, con un aviso en la app que los invita.
- **Regla de desempate** escrita, porque los empates van a ser frecuentes.
- **Menores de 18** fuera del ranking.

A medir desde el primer día: cuántos alumnos con plan de 2 por semana aparecen en la lista, y cuántos se ocultan.

### Fase 4. Eventos

- **Evento como cosa propia**: fecha única o repetición, cualquier día incluido el domingo, cupo, sede o ciudad.
- **Anotarse y ver quiénes van**, reutilizando la lista de anotados.
- **Asistencia** por QR o a mano, con su Aura propia.
- Se muestran dentro de la pestaña Comunidad.

### Fase 5. Hitos de clases y racha por semanas

- **Hitos** por cantidad de clases (10, 25, 50, 100, 150), con crédito retroactivo, celebración e insignia en la foto por dos días.
- **Racha por semanas basada en asistencias.** El día que salga, unos 500 alumnos ya tienen 4 semanas o más.

Límite: las asistencias se registran desde marzo de 2026. A los alumnos más antiguos no se les pueden contar las clases anteriores.

### Fase 6. Accionables para el profe (admin)

No es una lista de alumnos sino una lista de cosas para hacer. Cada alumno de la clase cae en uno o más grupos, y cada grupo trae su indicación.

| Grupo | De dónde sale el dato | Qué hace el profe |
|---|---|---|
| Sesión de prueba | Reserva marcada como prueba (ya existe la etiqueta) | Ver para qué está. No exigirle la sesión completa: ejercicios específicos para que muestre su fuerza. Todavía tiene que entender cosas de su cuerpo antes de sumarse a la dinámica de bloques |
| Nuevo (primer mes de membresía) | Fecha de la primera membresía paga | Estar encima. Asegurarse de que entiende la mecánica de trabajo |
| Lesión o registro negativo | Registro del día de salud (ya lo ve el profe) y el dolor declarado al ingresar | Adaptar la carga y preguntar antes de empezar |
| Vuelve tras ausencia | 2 semanas o más sin asistencias | Recibirlo, preguntar qué pasó, bajarle la carga |
| Hito o cumpleaños hoy | Conteo de clases de la fase 5, fecha de nacimiento, aniversario | Felicitarlo delante del grupo |

Queda por definir con Matías y los profes: el texto exacto de cada indicación y si hay más motivos para agrupar.

### Queda para después

- **Niveles en el perfil.** Con el reparto actual los cortes caerían cerca de 70, 185, 313 y 455 puntos.
- **Premios** (club de los constantes o descuento a los primeros): se decide con datos del ranking.
- **Filtros por ciudad y país** y **"Leyenda del horario"**.
- **Lista de nuevos que no vinieron en su primera semana**: pasa a "Tu primer mes".

## 8. Milestone 2. Tu primer mes en el Templo

Objetivo: que el alumno nuevo venga en su primera semana y llegue a 4 clases o más en sus primeros 28 días.

Por qué importa: entran unos 120 alumnos nuevos por mes, uno de cada tres viene 3 veces o menos en su primer mes, y de esos sigue a los 90 días entre el 5 % y el 21 %.

### B1. Definir "nuevo" y dejar la medición fija

- Hoy "nuevo" se calcula desde la creación de la cuenta. Pasa a contarse desde la primera membresía paga.
- La medición de la sección 3 queda como consulta guardada para repetirla cada mes.

### B2. El recorrido de 4 semanas en la app

- **Tarjeta "Tu primer mes"** en Mi Templo con el avance.
- **Hitos tempranos con Aura**: primera clase, primera semana con asistencia, cuarta clase, octava clase, foto subida, primer Aura regalada, Guía vista.
- El primer premio llega en la semana 1 y no a los 3 meses.

### B3. El profe sabe y actúa

- **Etiqueta "1.ª clase", "2.ª clase", "3.ª clase"** en el detalle de la clase, sobre el grupo "Nuevo" de los accionables del milestone 1.
- **Aura de bienvenida** que el profe da en la primera clase.
- **Lista de nuevos en riesgo** para el staff: nuevos que no vinieron en sus primeros 7 días. Hoy serían unos 25 por mes.

### B4. Mensajes automáticos de los 28 días

- El motor de avisos por reglas ya existe y se configura desde el admin, pero solo alcanza a alumnos activos y cuenta los días desde la creación de la cuenta.
- Se le agrega el conteo desde el inicio de la membresía y el alcance a quienes tienen sesión de prueba, para los videos previos a la prueba que se hablaron en la reunión.

### B5. Cierre del mes

- **Tarjeta compartible** "Mi primer mes" para WhatsApp.
- **Paso de nivel**: el pase automático del nivel de entrada al siguiente no está implementado. El cierre del mes es el momento natural.

Pregunta abierta: decidir si es una experiencia incluida en cualquier plan o un plan de entrada que se vende.

## 9. Tickets y precio por horario (no se construye por ahora)

Con los datos de la sección 3, recomiendo **no construirlo ahora**.

- **No hay horarios llenos que descomprimir.** La idea de cobrar menos en horarios vacíos sirve cuando hay horarios con cola. Hoy la franja más concurrida está al 48 %.
- **"Horario valle" sería casi toda la grilla.** 199 de 281 horarios están por debajo de la mitad de su cupo.
- **Pasar a créditos pone en riesgo ingresos.** Quienes pagan 6 clases por semana usan el 41 %. Si pagaran por lo que usan, pagarían menos.
- **La versión chica tampoco rinde.** "La clase valle no gasta" solo le sirve a quien llega al tope de su plan, y los de 2 por semana usan el 69 %.

Lo que los datos sí sugieren mirar con Matías:

- **La cantidad de horarios.** Con clases al 40 % del cupo, la pregunta es si conviene juntar horarios, no cómo cobrarlos.
- **El plan de 6 por semana.** Se usa menos de la mitad. Puede ser una oportunidad de retención (que vengan más) antes que de precio.

Si más adelante se llenan horarios, el camino queda descrito: registro de consumo por clase, franja valle por regla semanal fija y publicada, y un piloto en una sede. La regla semanal sería estable: 9 de cada 10 horarios valle lo siguen siendo dos semanas después.

## 10. Decisiones

Tomadas por Franco el 26/11:

| Tema | Decisión |
|---|---|
| Orden | Comunidad primero, con eventos sí o sí. "Tu primer mes" después |
| Primera entrega | Eventos, hitos y racha semanal, ranking y pestaña Comunidad |
| Ranking | Muy acotado: quienes más Aura sumaron esta semana. Tu sede, todas si tu plan es de todas, y el general |
| Barra de abajo | Guía y Planes en un mismo espacio donde hoy está Planes. Comunidad donde hoy está Guía |
| Asistencia a mano | Primero entender: guardar quién marca y por qué. No se toca el Aura |
| Premios | Ninguno por ahora |
| "No participo" | Sigue sumando en privado. Interruptor general y por partes para mostrarse o no en cada registro |
| Barcelona | En el ranking solo quienes eligieron mostrarse |
| Lista para profes | Lista de accionables por grupos, dentro del milestone de Comunidad. Grupos de la primera versión en la fase 6 |
| Wrapped 2026 | Se deja de lado este año |
| Tickets | No se construye por ahora |

Pendientes:

1. **Primer mes.** ¿Experiencia incluida en cualquier plan, o plan de entrada que se vende? Se decide al abrir ese milestone.
2. **Con Matías:** validar los tres cambios respecto de la reunión (no restar Aura, sin descuento al top 10 por ahora, ranking semanal por sede), y mirar la ocupación del 40 % y el plan de 6 por semana.
3. **Con los profes:** el texto de cada accionable y el reglamento del Aura que regalan.

## 11. Cómo sabemos que funcionó

| Qué | Hoy | Qué se mira después | Quién lo confirma además de nosotros |
|---|---|---|---|
| Tu primer mes | 66 % de los nuevos llega a 4 clases en 28 días. 23 % no viene en la primera semana. Entre 38 % y 51 % sigue al día 90 | Las mismas tres cifras, por mes de ingreso | Recepción y profes: cuántos nuevos reconocen por nombre |
| Comunidad 2 | 8 % de los asistentes regaló Aura. 30 % de asistencias a mano. 6 alumnos ocultos | Asistencias por alumno por semana, asistencias a mano por sede, alumnos en "no participo" | Los profes: que arriba del ranking estén quienes ellos nombrarían |

Los umbrales de éxito se acuerdan con Matías sobre estas cifras antes de construir.

## 12. Lo que queda afuera

- **Restar Aura** como castigo.
- **Wrapped 2026.**
- **Niveles y premios**, hasta tener datos del ranking.
- **Tickets, créditos y precio por horario**, hasta que haya horarios llenos.
- **Compra desde la app**: no hay pasarela de pago.
- **Muro con publicaciones libres de los alumnos**: pide moderación. En los gimnasios revisados lo social se limita a reaccionar al resultado o a la asistencia de un compañero.
- **Comunidad entre gimnasios de Kaia**: sigue en espera hasta que haya un segundo gimnasio.
