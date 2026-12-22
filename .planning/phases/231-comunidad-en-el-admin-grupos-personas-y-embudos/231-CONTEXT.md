# Phase 231: Comunidad en el admin — grupos, personas y embudos - Context

**Gathered:** 2026-12-21
**Status:** Lista para planificar (22-12). Franco descartó la consulta a los profes (los grupos son dinámicos), dejó las herramientas de la página Comunidad como están (Q-03) y vio la maqueta antes de planificar.
**Rama / worktree:** `feat/comunidad-analiticas` en `/home/franco/projects/et-comunidad-analiticas`, igual a `origin/master` `590a8f415` (la 230 ya está en master).
**Maqueta con datos reales (22-12):** `/home/franco/projects/el-templo/.docs/comunidad-2026-12-21/maqueta/maqueta-comunidad-admin.html` (fuente: `plantilla.html`; números: `../consultas/m1_maqueta.py`). Es la referencia de orden, textos y tablas de la pantalla. Tiene nombres reales: no se copia al repo ni se publica. La misma pantalla sin datos ni nombres está en `231-MAQUETA-sin-datos.html`, en esta carpeta.
**De dónde sale:** `/home/franco/projects/el-templo/.docs/comunidad-2026-12-21/`: `AUDITORIA-datos-comunidad.md`, `ANALISIS-comunidad-2026-12-21.md`, `NOMBRES-por-grupo-y-sede.md`, y las consultas y scripts en `consultas/`.
**Dos fases (Franco, 21-12):** tres era demasiado. La 230 es la de medición; esta es la de pantallas. No espera a la 230.

<domain>

## Phase Boundary

Se rehace Analíticas → Comunidad del admin para decidir dónde poner el esfuerzo de comunidad. Cada bloque responde una de cinco preguntas, y lo que no responde ninguna se saca:

1. ¿Quiénes son el núcleo y qué hacen que el resto no?
2. ¿Quiénes están a un paso?
3. ¿Qué función hace volver y cuál se abre una vez y se abandona?
4. ¿En qué paso se pierde la gente dentro de cada función?
5. ¿Cambia según plataforma, sede, antigüedad y plan?

Solo entra lo que sobrevivió al análisis del 21-12. Trabaja con los datos que ya existen (Aura y lista de la clase, más lo parcial de compartir y encuentros). Lo que todavía no se mide aparece como "sin medir".

No entra: gráficos, nada que vea el alumno, el desafío de la barra, Aura para las primeras clases de los nuevos, niveles o premios.

</domain>

<decisions>

## Decisiones

### A. De Franco (21-12). No se vuelven a discutir

- **P-01** Sin gráficos nuevos. Cada bloque responde una de las cinco preguntas; lo que no, queda afuera.
- **P-02** Cada grupo abre una lista de personas con nombre y sede.
- **P-03** Lo que no se mide dice "sin medir", nunca cero.
- **P-04** Cada porcentaje dice sobre cuántos está calculado.
- **P-05** Las comparaciones se hacen siempre dentro de la misma franja de asistencia y antigüedad.
- **P-06** Un grupo que no se sostiene de una quincena a la siguiente no se muestra.
- **P-07** Cada número de pantalla cuadra exacto con una consulta independiente sobre prod y tiene test de integración.
- **P-08** Las sedes se nombran por calle.
- **P-10 (22-12)** En los cortes de B-6, "se sostiene" pide 8 puntos o más, con el mismo signo, en las dos quincenas. En todo lo demás sigue en 10 (D-08). Jujuy es hoy el único corte global que pasa (9,2 y 11,6 puntos); como el 8 se eligió después de ver los datos, se vuelve a mirar con la quincena siguiente.
- **P-11 (22-12)** No se consulta a los profes por los nombres: los grupos cambian cada quincena.
- **P-12 (22-12)** Las herramientas de la página Comunidad y "Regalos por profe" no se tocan en esta fase; Franco las mira cuando la pantalla esté en master.
- **P-09** Fuera de alcance: desafío de la barra, Aura para las primeras clases de los nuevos, niveles o premios nuevos, cualquier cosa visible para el alumno.

### B. Definiciones que salieron del análisis (firmes desde el 22-12)

- **D-01 Unidad de tiempo: la quincena**, dos semanas de lunes a domingo. La pantalla muestra la última quincena cerrada y la compara con la anterior. Se puede elegir una quincena anterior, nunca una en curso.
- **D-02 Cuatro grupos**, sobre alumnos (no staff, no cuentas borradas) con al menos una asistencia en la quincena:
  - **Da**: regaló Aura al menos una vez.
  - **Mira**: abrió alguna lista de clase y no regaló.
  - **Con app, sin comunidad**: abrió la app, y ni lista ni regalo.
  - **Sin app**: no abrió la app.
- **D-03 Descartado en el análisis, no se construye:** partir "Da" en núcleo y ocasional, "regaló una sola vez" como grupo, y escalas por cantidad de listas abiertas. No se sostuvieron entre quincenas.
- **D-04 A un paso** = "Con app, sin comunidad" con 3 o más asistencias en la quincena. Se muestra partido por el cartel de comunidad: lo aceptó, no lo respondió. Los que dijeron que no van aparte, con otro nombre: eligieron quedar afuera.
- **D-05 Segundo grupo cercano:** "Mira" con 5 o más asistencias en la quincena que nunca recibió Aura, ni de compañero ni de profe, **hasta el último día de esa quincena** (lo recibido después no cuenta). **Agregado de Claude**, mostrado a Franco el 22-12: no está en la definición literal de Franco, pero recibir Aura es lo que más separa al que da del que mira.
- **D-06 Franjas:** asistencia por quincena 1-2, 3-4, 5-6, 7 o más. Antigüedad desde la primera suscripción que no sea de prueba o la primera asistencia, la que sea anterior: menos de 1 mes, 1 a 3, 3 a 12, más de 12.
- **D-07 "Ajustado"** quiere decir: llevado a la misma mezcla de franjas de asistencia y antigüedad que el grupo con el que se compara. Si una franja no tiene gente del otro lado, no entra en la cuenta y se dice cuántos quedaron afuera.
- **D-08 Una diferencia se muestra como "se sostiene"** solo si tiene el mismo signo en las dos quincenas y al menos 10 puntos en las dos. Si no, se muestra como "no se sostiene". No se esconde. En los cortes de B-6 el umbral es 8 (P-10). Los dos umbrales son constantes con nombre en el módulo de definiciones.
- **D-12 Mínimo para comparar (agregado de Claude, mostrado a Franco el 22-12):** si alguno de los grupos que se comparan tiene menos de 30 personas en alguna de las dos quincenas, se muestran las cantidades y, en lugar de la marca, "Son muy pocos".
- **D-13 Contra quién se compara un corte:** contra el resto de los alumnos con app (los que no están en esa fila), llevados a su misma mezcla de asistencia y antigüedad. En el corte por antigüedad se ajusta solo por asistencia.
- **D-09 Fechas.** Asistencia y regalo: por la fecha de la clase (`session_date`), que ya es local. Lista abierta: por el día en que se abrió, en la zona de la sede. App abierta: por el día del arranque en la zona de la sede; usar comunidad ese día también cuenta como app abierta. Nunca UTC.
- **D-10 Sede de la persona en la quincena:** donde más asistió en esa quincena, no su sede de ficha.
- **D-11 Plataforma:** por persona. Primero la del último arranque que la trae (app 1.11.0 o posterior); si no, la del token de notificaciones cuando tiene una sola; si no, "sin dato". La pantalla aclara que es por persona y desde cuándo hay dato.

- **D-14 "Alumno" (Claude, 22-12)** es `users.role = 'member'` sin `deleted_at`, como en el análisis y la maqueta. Las cuentas con membresía bonificada o de entrenamiento entran, en la fila "Bonificado" del corte por plan.
- **D-15 Desempate de D-10 (Claude, 22-12):** si asistió igual en dos sedes, la de la última asistencia de la quincena; si sigue igual, el id de sede menor. El filtro de sede se aplica después de calcular la sede de la persona. Los embudos por asistencia filtran por la sede de la asistencia.
- **D-16 Plan (Claude, 22-12):** el que estaba vigente el octavo día de la quincena (el segundo lunes), no el de hoy. Si hay varios, el de mayor duración. Filas: Mensual (hasta 31 días), 3 a 4 meses (hasta 120), 6 meses o más, De prueba, Bonificado (`membership_kind` distinto de `paga`), Wellhub, Sin plan vigente.
- **D-17 Wellhub (Claude, 22-12)** es `wellhub` más `wellhub_manual`, tomado de `shared/wellhub-sources.ts`.
- **D-18 Datos que solo existen como están hoy (Claude, 22-12):** foto aprobada, respuesta al cartel y notificaciones activas se leen al momento de abrir la pantalla, también para una quincena pasada. La pantalla lo aclara en una línea.
- **D-19 Vuelta (B-4) (Claude, 22-12):** "la usaron una semana y la volvieron a usar la siguiente" compara la primera semana de la quincena con la segunda, entre quienes asistieron las dos. "La usaron en la quincena anterior y en esta no" cuenta a quienes la usaron en la quincena anterior, asistieron las dos semanas de esta y no la usaron en ninguna.
- **D-20 Días en la zona de cada sede.** La maqueta usó la hora argentina para todas las sedes, así que Barcelona puede diferir en unidades; manda D-09. La tabla de zonas de los SQL de T-03 llega hasta octubre de 2028: el SQL lo dice en su encabezado.
- **D-21 "Tiene la app" en los embudos (Claude, 22-12):** la persona abrió la app alguna vez hasta el día siguiente al cierre de esa quincena. Abrir es lo de D-09: un arranque, una lista o un regalo. Lo que pase después no cambia una quincena ya cerrada. No es lo mismo que el grupo "Sin app" de D-02, que mira solo la quincena: alguien que tiene la app y no la abrió en esas dos semanas es "Sin app" en los grupos y pasa el paso "tiene la app" en el embudo. Única salvedad: durante el primer lunes después del cierre, la quincena recién cerrada todavía puede moverse un poco (arranques y regalos de ese lunes); `231-HUMAN-UAT.md` lo aclara.
- **D-22 Compartir se cuenta por personas, no por piezas (Claude, 22-12):** en "Tu 2026" lo visto y lo compartido son filas distintas, así que por pieza los pasos no encadenan. La maqueta contaba piezas: los números de la pantalla son más bajos. La pantalla dice que son personas.
- **D-23 País (Claude, 22-12):** "Todas las sedes" son las del país elegido, como en las demás pestañas de Analíticas. Precisa L-03: el dueño elige país y el admin ve el suyo. La maqueta sumaba Argentina y España: sus totales son más altos.
- **D-24 "Mismo horario" (Claude, 22-12):** con 3 asistencias o más, el 60 % o más empieza a la misma hora, sin importar el día. La maqueta usaba el id del horario, que cambia con el día de la semana: los porcentajes de ese rasgo cambian.
- **D-25 Redondeo (Claude, 22-12):** los porcentajes se muestran enteros. Las diferencias se redondean a un decimal, mitad hacia arriba, antes de compararlas con el umbral de D-08 o P-10: 9,96 puntos cuentan como 10.

### C. Bloques de la pantalla

- **B-1 Quiénes dan (pregunta 1).** Cuántos son, sobre cuántos asistieron. Qué los separa de "Mira" dentro de la misma franja: recibió Aura de un compañero, tiene foto aprobada, y el resto de los rasgos con su marca de "se sostiene" o "no se sostiene". Abre la lista de personas.
- **B-2 Movimiento entre quincenas (preguntas 1 y 2).** La tabla de quién pasó de qué grupo a cuál, y cuántos cambiaron en total. Cada celda abre su lista.
- **B-3 A un paso (pregunta 2).** Los grupos de D-04 y D-05, cada uno con su lista.
- **B-4 Qué función hace volver (pregunta 3).** Por función: de los que la usaron una semana y asistieron la siguiente, cuántos volvieron a usarla; y cuántos la usaron una vez y no repitieron. Filas: lista de la clase, regalar Aura. Compartir, encuentros, Olimpo y Ágora: "sin medir" con la razón (desde cuándo hay dato o qué falta).
- **B-5 Dónde se pierden (pregunta 4).** Un embudo por función, en pasos con "x de y":
  - Aura: asistió → tiene app → abrió la app el día de la clase o el siguiente → abrió la hoja de regalar (sin medir) → regaló. Partido por cómo se tomó la asistencia (QR, a mano, Wellhub).
  - Lista: asistió → tiene app → abrió la app ese día o el anterior → abrió la lista de esa clase.
  - Compartir: por tipo de pieza. Solo "semana" tiene los tres pasos; en las otras, el paso que no se registra dice "sin medir".
  - Encuentros: por encuentro. Avisados → leyeron algún aviso → vieron el encuentro (sin medir) → se anotaron → siguen en lista → fueron (sin medir). "Leyó el aviso" deja de poder calcularse para avisos de más de 90 días: ahí dice "sin medir".
- **B-6 Cambia según (pregunta 5).** La mezcla de grupos por plataforma, sede, antigüedad y plan, entre quienes tienen app, cruda y ajustada, con la marca de D-08. Cada fila abre su lista.

### D. Listas de personas

- **L-01** Toda cifra de grupo abre la lista de las personas que la componen: nombre, sede (por calle), asistencias en la quincena y el dato que la pone ahí. Con enlace a la ficha.
- **L-02** La lista sale de la misma consulta que el número: la cantidad de filas es el número.
- **L-03** Los mismos permisos y el mismo alcance por sede que tiene hoy Analíticas → Comunidad: dueño y admin ven todo, admin_sede ve solo su sede. Profes, recepción y gestión no entran. (Corregido el 22-12: antes decía "solo dueño".)

### E. Qué se saca

- **Q-01** De Analíticas → Comunidad se van todos los bloques de hoy: alumnos activos, aparecen y ocultos, sin responder el cartel, con foto, el gráfico de Aura por semana, los totales de Aura, la tabla de encuentros, Ágora 7 y 30 días y "abrieron la lista". Ninguno responde una de las cinco preguntas, y dos estaban mal (Ágora 30 días sale de una fecha que se pisa; "abrieron la lista" contaba inactivos, alumnos en prueba y staff).
- **Q-02** De la página Comunidad se va el bloque "Cómo se está usando" (lo reemplaza B-5).
- **Q-03 (Franco, 22-12)** Las herramientas de trabajo de la página Comunidad se quedan como están (revisar fotos, dar Aura, valor del regalo, lista de regalos con anulación, alta de encuentros y sus anotados) y también "Regalos por profe".

### F. Técnicas, resueltas por Claude (Franco puede vetar cualquiera)

- **T-01** Rutas nuevas bajo `/api/admin/analytics/community/…`; la ruta actual `GET /api/admin/analytics/community` se retira junto con su test cuando el admin deja de usarla.
- **T-02** Las definiciones de B viven en un solo módulo de la API. La pantalla, las listas y los tests las toman de ahí. No se repiten en SQL suelto dentro del servicio.
- **T-03 Verificación independiente (P-07).** Por cada número de pantalla hay un archivo SQL de solo lectura en el repo, escrito a partir de las definiciones de este documento y no del código del servicio. Un script corre esos SQL contra prod por el canal de solo lectura y compara con los números que devuelve el endpoint. Para eso la pantalla tiene "Descargar números", que baja el mismo JSON que consume. La fase no se cierra hasta que la comparación da cero diferencias.
- **T-04** Se calcula al pedirlo, sin tablas de resumen. Una quincena son unas 4.000 asistencias y 6.000 filas de lista.
- **T-05** Sin gráficos: tablas y cifras. Los componentes de gráfico que usaba la pestaña se sacan si nadie más los usa.
- **T-06** Todo texto de "sin medir" lleva la razón en una línea y sale de una tabla única (qué función, qué paso, desde cuándo hay dato), así, cuando la medición de la fase 230 tenga datos, solo cambia esa tabla.

</decisions>

<prod_data>

## Números de referencia (prod, solo lectura, corte 21-12)

Sirven para que el planificador dimensione y para comparar al final. Pueden diferir en unidades de los de la pantalla porque el análisis fechó los regalos por el día en que se dieron y la pantalla usa la fecha de la clase (D-09).

- Quincena del 23/11: 949 asistieron. Da 151, Mira 473, con app sin comunidad 229, sin app 96.
- Quincena del 7/12: 914 asistieron. Da 164, Mira 463, con app sin comunidad 188, sin app 99.
- En las dos quincenas: 756. Cambiaron de grupo 239 (32 %).
- A un paso: 132 y 104. Miran, vienen 5 o más y nunca recibieron hasta el fin de esa quincena: 105 y 54 (el análisis decía 69 y 53 porque descontaba lo recibido después).
- Vuelta a la semana siguiente: lista 80 a 84 %; regalar 55 a 64 %.
- Embudo de Aura en cuatro semanas: 7.034 asistencias, 700 regalos.
- Cortes con la regla de P-10, contra el resto: solo Jujuy (Da 9,3 % contra 18,5 %, y 9,2 % contra 20,8 %). Menos de un mes de antigüedad no pasa (5 y 6 puntos).

</prod_data>

<code_context>

## Qué ya existe

- Pantalla actual: `el-templo-admin/src/components/analytics/ComunidadTab.vue`, montada en `pages/AnaliticasPage.vue`; pedidos en `composables/useAnalyticsApi.ts`; tipos en `types/analytics.ts`.
- API actual: `GET /api/admin/analytics/community` en `el-templo-api/src/modules/analytics/routes.ts`, servicio `community-service.ts`, test `test/analytics/community.test.ts`.
- Bloque a sacar de la página Comunidad: `weeklyGiftUsage` en `el-templo-api/src/modules/aura/gift-admin-queries.ts` y su componente en `el-templo-admin/src/components/comunidad/`.
- "Activo" y plan vigente: `el-templo-api/src/modules/shared/membership.ts`.
- Hoy no existe ninguna lista de personas a partir de un grupo de comunidad; el antecedente más parecido es `GET /admin/analytics/churned-members`.
- Las rutas bajo `/api/admin/analytics` exigen su caso de aislamiento por ruta (gate ISO-03) además del manifiesto.
- El CI no corre el chequeo de tipos del admin: correr `vue-tsc` a mano.

</code_context>

<deliveries>

## Entregas (cada una se prueba sola)

1. Módulo de definiciones (grupos, franjas, quincenas, fechas) con tests.
2. Grupos, movimiento entre quincenas y listas de personas (B-1, B-2, L-01 a L-03).
3. A un paso (B-3).
4. Vuelta por función (B-4).
5. Embudos (B-5).
6. Cortes (B-6).
7. Pantalla nueva y retiro de lo viejo (Q-01, Q-02).
8. Verificación independiente contra prod (T-03).

## Tabla decisión → requisito → test (semilla; el planificador le pone nombre a cada test)

| Req    | Qué tiene que pasar                                                                                                                       | Cómo se comprueba                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| REQ-01 | Cada alumno que asistió en la quincena cae en exactamente uno de los cuatro grupos, y la suma da el total                                 | Integración con un caso por grupo y los bordes (regaló y miró; staff; cuenta borrada; asistió sin app) |
| REQ-02 | La tabla de movimiento suma, por fila y por columna, lo mismo que los grupos de cada quincena entre quienes asistieron en las dos         | Integración                                                                                            |
| REQ-03 | El número de cada grupo es igual a la cantidad de filas de su lista, y la lista trae nombre y sede por calle                              | Integración, por cada grupo y cada celda                                                               |
| REQ-04 | A un paso respeta 3 o más asistencias y separa a quien dijo que no al cartel                                                              | Integración con los tres casos del cartel                                                              |
| REQ-05 | "Mira y nunca recibió" excluye a quien recibió Aura hasta el fin de la quincena, de compañero o de profe, y no a quien la recibió después | Integración                                                                                            |
| REQ-06 | La vuelta por función se calcula solo entre quienes asistieron las dos semanas, y muestra "x de y"                                        | Integración                                                                                            |
| REQ-07 | Una función sin dato suficiente devuelve "sin medir" con su razón, y nunca un cero                                                        | Integración por cada función y paso sin medir                                                          |
| REQ-08 | Cada paso de cada embudo es un subconjunto del anterior y muestra "x de y"                                                                | Integración por embudo                                                                                 |
| REQ-09 | El embudo de Aura separa QR, a mano y Wellhub                                                                                             | Integración                                                                                            |
| REQ-10 | La comparación ajustada usa solo franjas con gente de los dos lados y dice cuántos quedaron afuera                                        | Integración con una franja vacía de un lado                                                            |
| REQ-11 | La marca "se sostiene" sigue D-08 (10 puntos), P-10 (8 en los cortes) y D-12 (menos de 30, "Son muy pocos")                               | Unitario sobre la regla, con los bordes 7,9 / 8 / 9,9 / 10 y 29 / 30                                   |
| REQ-12 | Las fechas se cortan por la zona de la sede: una lista abierta a las 23:30 del domingo cae en esa quincena                                | Integración con fechas relativas, sin fecha fija                                                       |
| REQ-13 | Todo porcentaje de la respuesta viene con su numerador y su denominador                                                                   | Test de forma sobre toda la respuesta                                                                  |
| REQ-14 | Un dueño de otro gimnasio no ve nada de este, admin_sede ve solo su sede (números y listas) y los demás roles reciben 403                 | Casos ISO-03 por ruta + casos por rol y sede + tenancy en verde                                        |
| REQ-15 | La pantalla no tiene gráficos y no muestra ningún bloque de los retirados                                                                 | Revisión en pantalla + búsqueda en el código                                                           |
| REQ-16 | Cada número de pantalla coincide exacto con su consulta independiente sobre prod                                                          | Script de T-03 con cero diferencias, guardado en el cierre de la fase                                  |
| REQ-17 | Cada lista de personas se puede leer completa y buscar por nombre desde la pantalla                                                       | Revisión en pantalla contra la maqueta                                                                 |

</deliveries>

<deferred>

## Fuera de esta fase

- La red de regalos (quién le da a quién) como pantalla: quedó en el análisis. No responde sola ninguna de las cinco preguntas.
- "Recibir lleva a dar" como pantalla: es un hallazgo del análisis, no un número para seguir todas las quincenas.
- Avisos, alertas o acciones automáticas sobre los grupos.

## Pendiente para después, sin fase propia

Cuando la medición de la fase 230 lleve cuatro semanas completas en prod:

- Repetir el análisis del 21-12 sobre filas crudas (`consultas/b1` a `b8`), ahora con Ágora, Olimpo, encuentros, compartir y la hoja de regalar, y probar otra vez qué se sostiene entre quincenas.
- Reemplazar los "sin medir" que se sostengan: es cambiar la tabla única de T-06 y sumar las consultas, no una pantalla nueva.
- Tomar la plataforma de la tabla de la fase 230 (la del último arranque al momento del evento) y volver a probar Android contra iPhone.
- Si los cuatro grupos cambian al sumar funciones, Franco decide antes de tocar la pantalla.

Se pide como trabajo chico en su momento.

</deferred>
