# Fase 221 — Decisiones del planificador

**Escrito:** 2026-12-01, al planificar. Franco no estaba disponible: cada duda se resolvió con la opción más
conservadora. Acá está cada decisión, la alternativa y el porqué, para revisar.

Las decisiones de Franco están en `221-CONTEXT.md` (D-01 a D-29 y D-03b) y no se tocan. Las 26 propuestas del
`221-UI-SPEC.md` valen como decisión (la 9 quedó anulada por el Ajuste 1 del orquestador). Lo de acá es lo
que esos dos documentos dejaron abierto, o lo que el código mostró distinto de lo que daban por cierto.

## Para mirar primero

Cinco cosas donde el código no dice lo mismo que el CONTEXT o el UI-SPEC, o donde la decisión cambia algo
que Franco puede no esperar.

1. **Sacar las "sedes convocadas" cambia quién ve qué en el panel** (DP-12): un administrador de sede pasa a
   ver todos los encuentros de su país, no solo los de su sede (uno sin sedes asignadas sigue sin ver nada).
2. **La fase lleva tres migraciones** (DP-2 y DP-3). El CONTEXT decía "probablemente no lleva migración".
3. **El Olimpo de España va a estar casi vacío** (DP-21): allá nadie aparece por defecto, solo quien respondió
   "Acepto" o prendió la parte a mano.
4. **Una asistencia anulada no siempre resta** (DP-4): si el alumno ya gastó ese Aura en un descuento, hoy la
   anulación no deja ningún movimiento, así que tampoco resta en el Olimpo.
5. **El aviso del lunes sale una vez o ninguna** (DP-15): sale el lunes entre las 10:00 y las 20:00. Si el
   servidor estuvo caído en esa franja, esa semana no hay aviso (no sale de noche ni el martes). Nunca sale dos
   veces.

---

## Olimpo: qué cuenta y cómo se ordena

### DP-1. La lista de lo que cuenta, cerrada y escrita en un solo lugar

- **Qué se hace:** "Aura de la semana" suma clases, entrenamientos, plan a medida, bloques extra,
  estiramientos, encuentros, regalos (recibidos y el punto por regalar) y la semana de programa completada.
  Además resta la asistencia anulada, que el libro de Aura guarda con otro tipo. "Aura recibida" suma solo
  los regalos recibidos y resta los regalos anulados.
- **Queda afuera:** rachas, referidos, aniversarios, programa completo, foto de perfil, bienvenida, desafíos,
  canjes y los ajustes hechos a mano.
- **Por qué:** es D-01, D-02 y D-03b tal cual. Es una lista de lo que SÍ cuenta: un tipo de Aura nuevo no
  entra al Olimpo sin que alguien lo sume a la lista.
- **Para confirmar (lo marcó D-03b):** que el plan a medida (3 de Aura) y la semana de programa (8) cuenten.
- **Verificado en el código:** se revisó cada lugar que escribe en el libro. Los movimientos en contra que
  existen son cuatro: asistencia anulada, baja de un encuentro, regalo anulado y el punto de quien regaló
  retirado. Los tres últimos comparten tipo con su alta, así que entran solos.

### DP-2. Tres migraciones chicas, ninguna tabla nueva

- **Qué se hace:**
  - `0368`: un índice en el libro de Aura para sumar una semana (DP-3).
  - `0369`: el país de cada encuentro (DP-9).
  - `0370`: cuándo entró el alumno a Ágora por última vez, para el punto de aviso (DP-13).
- **Por qué tres y no una:** cada una va en el plan que la usa y en el mismo commit que su código, que es la
  regla del repo. Si una falla, no arrastra a las otras.
- **Ninguna crea una tabla,** así que no se tocan los conteos fijos de tablas de un gimnasio. Las tres son
  agregados (columna o índice): no borran ni cambian nada que el código de producción use hoy.
- **Números:** vistos el 2026-12-01 con `git ls-tree`, sin `git fetch`. La rama llega a 0367, master y
  staging a 0366, y la 220.1 no usa ninguno. Cada plan vuelve a mirar antes de crear la suya.

### DP-3. El índice del libro de Aura se agrega, no se mide primero

- **Qué se hace:** índice nuevo por gimnasio y fecha (`idx_aura_transactions_tenant_created`).
- **Alternativa:** medir en producción cuánto tarda la suma sin índice y decidir después. Pide entrar al
  servidor, que necesita el OK de Franco.
- **Por qué:** el libro no tiene ningún índice que empiece por la fecha. Sin él, sumar una semana obliga a
  recorrer el historial entero de todos los alumnos, cada vez que alguien abre Ágora o cambia de tabla, y eso
  crece todos los meses. Con el índice se leen solo los movimientos de esa semana. Es el mismo arreglo que se
  le hizo a las reservas el 25/11 (migración 0361), que ahí sí se midió: 78 mil filas contra 2.700.
- **Costo:** una escritura apenas más lenta cada vez que alguien suma Aura. No se nota.
- **Cómo se prueba:** un test le pide a MySQL el plan de la consulta real y comprueba que el índice figura
  entre los que puede usar.

### DP-4. Una asistencia anulada resta solo si la anulación dejó un movimiento

- **Lo que hay en el código:** al anular una asistencia se intenta retirar el Aura. Si el alumno ya no tiene
  ese saldo (lo canjeó por un descuento), la anulación se registra en el log y no deja movimiento.
- **Qué implica:** en ese caso raro, el alumno conserva en el Olimpo de esa semana el Aura de una clase que
  se anuló.
- **Qué se hace:** nada. Arreglarlo es cambiar cómo se anula una asistencia, que es de otra parte del sistema.
- **Alternativa:** que el Olimpo mire también la tabla de asistencias. Más consultas y dos fuentes de verdad.

### DP-5. "Aura recibida" sale del libro de Aura, no de la tabla de regalos

- **Alternativa:** sumar directo de la tabla de regalos, que ya tiene índice por fecha y por quien recibe.
- **Por qué el libro:** D-04 pide que un regalo anulado reste en la semana en que se anula. La tabla de
  regalos solo sabe que está anulado: lo borraría de la semana en que se dio. Además así las dos tablas del
  Olimpo salen del mismo lugar.
- **Depende de la 220.1:** el punto de quien regala queda guardado con una marca propia, así que no se mezcla
  con lo recibido. El plan 03 lo prueba regalando y anulando por el camino real.
- **Para tener en cuenta al decidir el tope semanal de regalos** (plan 07 opcional de la 220.1): hoy un alumno
  le puede regalar a la misma persona hasta 2 veces por semana. Si ese tope se saca, dos amigos que van
  juntos a 5 clases suman 10 cada uno en "Aura recibida" sin depender de nadie más, y pueden ocupar los
  primeros puestos de esa tabla todas las semanas. Esta fase funciona igual con el tope o sin él.

### DP-6. Quién entra cuando un empate no cabe: el que llegó antes a ese Aura

- **Qué se hace:** "llegó antes" es el momento de su último movimiento de la semana. Quien completó su total
  el martes entra antes que quien lo completó el jueves. Si dos coinciden al segundo, entra el del movimiento
  registrado primero.
- **El orden en pantalla dentro de un empate es ese mismo** (D-08 pedía un orden estable que no significara
  nada; D-14b pidió que quién entra fuera explicable). Usar un solo orden para las dos cosas evita que la
  pantalla muestre a alguien "arriba" de otro que quedó afuera.
- **Alternativa:** orden alfabético dentro del empate y el criterio de llegada solo para el corte. Dos reglas
  para explicar.
- **Efecto a saber:** quien recibe una resta (una asistencia anulada) pasa a "haber llegado" a su total en ese
  momento, o sea, más tarde.

### DP-7. La semana pasada se calcula en el momento, no se guarda

- **Qué se hace:** "Semana pasada" se arma igual que "Esta semana", con otras fechas.
- **Consecuencia (la anticipó el CONTEXT):** si alguien se ocultó o se quedó sin plan después del domingo,
  desaparece también de la semana pasada y los puestos de los demás suben.
- **Alternativa:** guardar una foto al cerrar la semana. Pide una tabla nueva y decidir qué pasa con quien se
  oculta después (seguiría figurando en la foto, que es peor para la privacidad).
- **Efecto sobre el aviso del lunes:** quien recibió "puesto 3" puede abrir la app más tarde y verse 2.º si
  alguien de arriba se ocultó. Es raro y favorable.

### DP-8. La semana empieza según la hora de la sede de quien mira

- **Qué se hace:** el lunes 00:00 se calcula con la zona horaria de la sede del alumno. Argentina y España
  tienen su propio lunes.
- **Caso que hoy no existe:** un país con sedes en dos husos. Ahí dos alumnos del mismo país verían la lista
  general con un corte de semana distinto por unas horas. No se resuelve porque no hay ningún país así.

---

## Olimpo: quiénes y qué sedes

### DP-20. El equipo ve el Olimpo y no figura; no ve encuentros (como hoy)

- **Lo que hay en el código:** la regla de acceso ya escrita dice que el equipo (profes, recepción,
  administración) siempre puede ver el Olimpo. Y las rutas de encuentros de la app ya le devuelven vacío a
  quien no es alumno.
- **Qué se hace:** se respetan las dos. Un profe que abre Ágora en la app ve el Olimpo de su país, con todas
  las sedes, sin fila propia y sin figurar en la lista aunque entrene. No ve encuentros (sección vacía).
- **Alternativa:** que el equipo tampoco vea el Olimpo. Es cambiar una regla que la 218 dejó escrita.

### DP-21. Sesión de prueba, Wellhub y España: lo que resulta de las reglas que ya existen

- **Plan vigente:** la misma regla que usa "quiénes van". Deja afuera a quien está con un plan de prueba (la
  clase de prueba, el invitado). Quien entra por Wellhub está o no según tenga un plan vigente que no sea de
  prueba: no hay una regla especial. Ninguno de ellos ve el Olimpo ni figura (ven el cartel de "plan vigente").
- **España:** un alumno de España solo está en el Olimpo si respondió "Acepto" o prendió "Aparecer en el
  Olimpo" a mano. Es la regla de la 219.1. Las listas de España van a tener pocas personas: los estados
  vacíos del UI-SPEC cubren ese caso.
- **Sedes virtuales o inactivas:** no tienen lista propia. Sus alumnos cuentan en "Todas las sedes".
- **Cambio de sede a mitad de semana:** el alumno pasa con todo su Aura a la sede nueva (lo decía el CONTEXT).

### DP-22. Qué sedes puede ver cada uno lo decide el servidor

- **Qué se hace:** el servidor arma la lista de sedes que puede ver quien mira y rechaza cualquier otra. Un
  alumno con plan de una sede que pidiera la tabla de otra sede recibe un "no permitido".
- **Por qué:** COM-02 dice que la lista de cada sede es para quien tiene plan de todas las sedes. Si lo
  decidiera la app, bastaría cambiar una dirección para verlas.
- **Nombre de cada sede:** el que está guardado, tal cual (la calle). No pasa por el arreglo que antepone
  "Sede" para la app vieja.

---

## Encuentros de todo el país

### DP-9. El país del encuentro se guarda en una columna; las "sedes convocadas" quedan sin uso y no se borran

- **Qué se hace:** cada encuentro guarda su país. Los que ya existen lo toman de la sede del lugar o, si era
  "en otro lugar", de la primera sede que tenían convocada. La columna vieja de sedes convocadas se queda en
  la tabla, vacía en los encuentros nuevos, y nada la lee.
- **Por qué no se borra:** staging y producción comparten el servidor de base de datos. Borrar una columna
  desde staging rompería el código que esté corriendo en producción hasta que se actualice.
- **El relleno se puede repetir:** staging y producción comparten servidor, así que la migración puede volver
  a correr con código nuevo ya en uso. El `UPDATE` deja afuera a los encuentros "en otro lugar" con la lista de
  convocadas vacía (la forma de todo encuentro nuevo), para no pisar con `AR` a uno de España. Un test lo
  corre dos veces con una fila así.
- **Efecto a saber:** un encuentro viejo que convocaba sedes de DOS países queda con un solo país (el de su lugar
  o el de su primera sede convocada). Revisar en producción cuáles son necesita el OK de Franco (implica entrar
  al servidor): queda anotado para el UAT.
- **Alternativas descartadas:** (a) deducir el país cada vez desde la sede o desde las convocadas, que deja
  vivo el dato que D-22 manda eliminar; (b) seguir llenando las convocadas con "todas las sedes del país",
  que envejece el día que abre una sede.

### DP-10. Un alumno sin sede asignada no ve encuentros (regla pura, sin caso de integración)

- La regla es la de hoy: sin país no se ve ni se anota, y no se le inventa uno (`sameCountry(x, null)` da falso,
  probado con un unitario en el plan 05).
- **Ese caso no existe en los datos:** `users.branch_id` es NOT NULL con clave foránea, así que no se puede
  sembrar un alumno sin sede en un test de integración. Prohibido hacer `ALTER` en la base de tests para
  forzarlo. El código conserva el `null` como tipado defensivo.

### DP-11. De dónde sale el país al crear un encuentro

- **Qué se hace, en este orden:** la sede elegida como lugar (o la sede del horario, si es reservable); si es
  "En otro lugar", la respuesta a "¿En qué país?"; si esa pregunta no se mostró, el país de quien lo crea.
- **Cuándo se muestra la pregunta (Propuesta 22):** solo con "En otro lugar" y solo si quien crea ve sedes
  de más de un país en el panel.
- **Límite:** quien no es dueño no puede crear un encuentro para un país que no es el suyo, ni mandando un
  país distinto en el pedido ni poniendo el lugar en una sede de otro país (403 en los dos casos).
- **Al editar:** el lugar se puede cambiar, pero no a una sede de otro país. El país de un encuentro
  publicado no cambia (ya hay gente anotada de ese país).

### DP-12. Un administrador de sede ve los encuentros de su país

- **Cómo era:** veía los encuentros que convocaban a alguna de sus sedes, o que se hacían en una de ellas.
- **Cómo queda:** con D-22 todo encuentro es para todas las sedes de su país, así que "convoca a mi sede"
  pasa a ser "es de mi país". Ve todos los de su país. Sigue sin poder crear ni editar (eso es de dueños y
  administradores, y no cambia).
- **Sin sedes asignadas:** en este repo una lista de sedes vacía significa "no ve nada" (`enforcedBranchIds`,
  `branch-access.ts`). Un administrador de sede sin sedes asignadas sigue sin ver ningún encuentro: la regla del
  país no le abre la lista (si no, vería los nombres completos de los anotados, también los que se ocultaron).
  Lo que puede escribir (crear y editar) no cambia con esta fase.
- **Alternativa más cerrada:** que vea solo los que se hacen en una de sus sedes. Dejaría de ver encuentros
  "en otro lugar" a los que sus propios alumnos están anotados.

### DP-18. La lista de próximos: hasta 30, y sin repetir consultas por cada encuentro

- **Lo que había:** armar la tarjeta de UN encuentro cuesta entre 8 y 10 consultas. Listar 10 con el código
  de hoy serían unas 100.
- **Qué se hace:** lo que se repite (quién mira, sedes, fechas del grupo, cuántos van, si está anotado, las
  caras) se lee una sola vez para todos los encuentros de la lista. La tarjeta de Mi Templo y la página del
  encuentro pasan por el mismo código nuevo, así no quedan dos formas de armar un encuentro.
- **Excepción:** los encuentros reservables piden sus caras a Reservas de a uno. Son pocos.
- **Tope de 30:** más que eso no entra en una fila que se desliza. Hoy hay uno o dos encuentros por mes.
- **Cómo se prueba:** un test cuenta las consultas con 2 encuentros y con 6, y tienen que dar lo mismo.

### DP-19. Encuentros pasados: los mismos que el alumno habría podido ver

- **Qué se hace:** entre los pasados no figura un encuentro "solo alumnos activos" para quien no tiene plan,
  igual que en los próximos.
- **"Fueron" o "anotados" en un reservable:** dice "fueron" si a esa clase se le registró al menos una
  asistencia. Si no hay ninguna, se toma como "no se tomó asistencia" y dice "anotados" con las reservas
  (Propuesta 12).
- **Supuesto a verificar al ejecutar:** que después de pasada la clase las reservas sigan contándose igual
  que antes. El plan 09 lo comprueba con un test y, si no es así, cuenta las reservas por su cuenta.

### DP-13. "Nuevo" es por fecha, y cuenta desde la última vez que el alumno entró a Ágora

- **Qué se hace:** cada fecha es una tarjeta (Propuesta 10), así que una fecha agregada después a un
  encuentro ya publicado también aparece como nueva.
- **Alternativa (la sugería el mapa de patrones):** contar como nuevo solo el encuentro entero, no una fecha
  que se le suma.
- **Detalle:** la marca guarda segundos. Un encuentro publicado en el mismo segundo en que el alumno entra
  puede figurar como nuevo una vez más. Se prefirió eso a que un encuentro nuevo pase sin punto.

### DP-23. Cuándo se apaga el punto y cuándo se va "Nuevo"

- El punto del botón Ágora no se dibuja estando en Ágora. En la página de un encuentro (que ahora marca el
  botón Ágora, Propuesta 15) el punto sí puede verse: el alumno pudo llegar desde Mi Templo sin pasar por la
  lista.
- "Nuevo" se queda mientras el alumno sigue en la lista. Si abre un encuentro y vuelve, la lista se carga de
  nuevo y "Nuevo" ya no está. La app no guarda pantallas en memoria al navegar, y cambiar eso es de otra fase.
- El punto se apaga solo si la lista cargó bien y no hay un pop-up de consentimiento encima.

---

## Aviso del lunes

### DP-15. Un paso más del proceso que ya corre cada 5 minutos, con una marca por país y semana

- **Qué se hace:** no hay tarea programada nueva. El proceso que cada 5 minutos despacha notificaciones
  suma un paso: si en ese país es lunes, son entre las 10:00 y las 20:00, y esa semana todavía no se avisó, arma la lista
  general de la semana que terminó y avisa.
- **Cómo evita repetir:** una marca "semana avisada" por país, guardada en los ajustes del gimnasio. No hace
  falta tabla nueva.
- **Orden elegido:** primero se arma la lista, después se marca la semana, después se envía. Si la lista
  falla, se reintenta a los 5 minutos. Si algo falla mientras se envía, esa semana algunos se quedan sin
  aviso: nunca llega dos veces.
- **Solo el lunes y de día:** el aviso sale el lunes entre las 10:00 y las 20:00 de la hora de cada país. Si el
  servidor estuvo caído y no se corrió en esa franja, la semana se pierde a propósito: no sale de noche ni el
  martes. Un "terminaste la semana en el puesto 3" que llega a las once de la noche, o el martes, confunde más
  de lo que suma (D-20 pide una hora razonable de la mañana).
- **Alternativa:** una tarea programada propia, como el cierre semanal de tableros. Dispara un control de
  tenancy que obliga a tocar su lista de tareas y no aporta nada.

### DP-16. El aviso va en la categoría "motivación"

- **Qué implica:** quien apagó las notificaciones de motivación en su Perfil no lo recibe ni lo ve en la
  bandeja.
- **Alternativas:** "regalos de Aura" (tiene su propio interruptor, pero no es un regalo) o crear una
  categoría nueva (pide una migración sobre una lista cerrada de la base y un interruptor más en Perfil).
- Quien no tiene el teléfono registrado para notificaciones lo ve igual en la bandeja de la app.

### DP-17. Reciben el aviso todos los que comparten un puesto del 1 al 10

- Es la Propuesta 13. Con muchos empates pueden ser más de 10 personas (17 empatados en el 9.º puesto lo
  reciben todos). Todos leen su puesto real.
- Siempre sobre "Aura de la semana" y "Todas las sedes" de su país (D-19).

### DP-26. Riesgo anotado: tests viejos que corren el proceso completo un lunes

- Cinco archivos de test corren el proceso de 5 minutos entero con la hora real. Un lunes entre las 10:00 y
  las 20:00 el paso nuevo también corre adentro.
- Solo actúa si hay alumnos visibles con Aura sumada la semana anterior y con el teléfono registrado. El plan
  12 revisa esos cinco archivos y anota si alguno puede cambiar de resultado un lunes.

---

## App

### DP-24. `useEncuentroActions` no se toca

- **El problema que señaló el UI-SPEC:** cuando el cupo se llena justo, esa función recarga solo el encuentro
  de Mi Templo.
- **Qué se hace:** la función ya devuelve qué pasó ("ok", "lleno", "error"). Ágora usa ese resultado para
  pedir de nuevo ESA tarjeta y reemplazarla en su lugar. Mi Templo queda exactamente igual.
- **Alternativa:** sumarle a la función una opción para Ágora. Toca código que comparten tres pantallas.

### DP-25. Las fechas de la semana usan la función que ya existe en Entrenar

- `weekRangeLabel` se importa desde donde está. No se mueve de carpeta: moverla toca los imports de Entrenar
  y sus tests sin ganar nada.

### DP-27. El tooltip de la regla se abre y se cierra sin medir nada

- Va siempre en el mismo lugar (debajo de la línea, a la derecha), como pide el UI-SPEC, así que no hay que
  calcular dónde ponerlo. "Tocar afuera" se detecta con un escucha en el documento que se saca al cerrar.

### DP-28. Ágora pide tres cosas al entrar, por separado

- Próximos encuentros, encuentros pasados y el Olimpo se piden en paralelo. Si una falla, las otras se ven.
- Cada combinación de tabla, sede y semana que el alumno ya miró en esa visita queda guardada y vuelve al
  instante. Al salir de Ágora no se guarda nada.

### DP-29. La dirección que abre la notificación acepta solo dos formas

- `/agora` y `/agora?semana=pasada&sedes=todas` (o `semana=esta`). Cualquier otra cosa se descarta y abre lo
  de siempre. Es la misma cautela que se tuvo con la dirección de un encuentro en la 219.
- La app que hoy está en las tiendas (1.9.x) no conoce Ágora: al tocar el aviso abre Mi Templo.

---

## Tercera tabla del Olimpo, "Aura del mes" (D-29, plan 22)

Franco la pidió el 2026-12-01 con la fase en ejecución, como una tercera tabla mensual.
D-29 fija qué suma (lo mismo que "Aura de la semana", acumulado en el mes calendario), los períodos ("Este mes" y
"Mes pasado"), que no lleva aviso y que la lista de tablas de la API pasa a decir el período de cada una. Lo
que sigue es lo que D-29 dejó abierto. Las decisiones DP-36 a DP-46 se escribieron al planificar el plan 22 y
los ajustes de los planes 14, 17, 18, 20 y 21.

**Para mirar primero (D-29):**

1. **El nombre "Aura del mes" lo eligió Claude** (D-29 lo dejó a su criterio, "a confirmar en el UAT") (DP-38). Cambiarlo es cambiar un texto del servidor: no pide publicar la app.
2. **El aviso del lunes no cambia y no hay aviso mensual** (DP-40). El primer lunes de un mes tampoco manda nada distinto.
3. **La suma del mes lee unas cuatro veces más filas del libro de Aura que la de la semana** con el mismo índice (DP-44). El plan 22 lo mide con datos de prueba; con los de producción no se midió (pide entrar al servidor).

### DP-36. El período es propio de cada tabla, y la respuesta trae los de la tabla elegida

- **Qué se hace:** cada tabla de `tables` suma `period` (`"week"` o `"month"`); la respuesta trae `periods` con los dos períodos de la tabla ELEGIDA (`esta` y `pasada`), cada uno con `start` y `end` (primer y último día, ambos incluidos, en la zona de la sede de quien mira); y la consulta usa `periodo` (`esta` | `pasada`). Desaparecen `weeks`, `selected.week` y el parámetro `semana`.
- **Sin compatibilidad hacia atrás:** la app todavía no existe y ninguna versión publicada llama a esta ruta. Los tests del plan 04 se actualizan sin perder cobertura (plan 22).
- **Alternativas:** (a) dejar `weeks` y sumar `months` al lado: más campos, y la app tendría que saber qué tabla usa cuál; (b) mandar los períodos de TODAS las tablas en un mapa: más datos que nunca se usan; (c) un solo parámetro que mezcle tabla y período (`mes-pasado`): contradice D-10, donde la tabla es un elemento de una lista.
- **Por qué:** es lo más chico que cumple "la app no puede darlo por sabido" (D-29). Una cuarta tabla de otro tamaño (un trimestre) pide un valor más de `period` y nada más en el contrato.

### DP-37. "Se reinicia ..." lo escribe la app según el tipo de período

- **Qué se hace:** la `rule` que manda la API no lleva frase de reinicio (la de las dos tablas viejas queda letra por letra como estaba). La última de las tres frases comunes del tooltip pasa a depender del `period` de la tabla: "Se reinicia cada lunes." o "Se reinicia el día 1 de cada mes.". El orden de las cuatro frases no cambia.
- **Alternativas:** (a) meter la frase en la `rule`: cambia el orden de las frases que el UI-SPEC fijó (el reinicio al final) y toca textos ya probados del plan 02; (b) un campo `reset` por tabla: un campo más en el contrato por una sola frase.
- **Costo:** un período de otro tipo (un trimestre) pide publicar la app igual, porque sus rótulos ("Este trimestre") viven en la app.

### DP-38. Clave `mes`, nombre "Aura del mes", mismos textos que la semanal con "del mes"

- **Qué se hace:** tercera tabla de la lista, clave `mes`, nombre "Aura del mes" (12 caracteres), bajada igual a la de "Aura de la semana", regla igual con "del mes" después de "encuentros". El filtro es el mismo (DP-42).
- **Alternativas de nombre:** "Aura mensual", o un nombre de la narrativa de El Templo (Franco prefiere esas palabras para las funciones de alumnos; "Hazañas" y "Ofrendas" ya se descartaron para las otras dos). Se tomó la forma de las otras dos porque es la que Franco ya aprobó.
- **Bajada:** idéntica a la de la semanal (la bajada no lleva palabra de período); lo que distingue a las dos es el nombre del botón.

### DP-39. Cómo se escribe el mes: "diciembre de 2026"

- **Qué se hace:** debajo de "Este mes" o "Mes pasado", el nombre del mes con el año. Lo escribe la app desde el `start` que manda el servidor.
- **Alternativa:** "1 al 31 de diciembre", el mismo formato que la semana ("23 al 29 de noviembre"). Dice lo mismo con más caracteres y sin el año; en enero, "Mes pasado: 1 al 31 de diciembre" deja la duda de qué año.

### DP-40. El aviso del lunes sigue sobre la tabla semanal, y la app lo pide por su clave

- **Qué se hace:** `olimpo-push.ts` sigue pidiendo `olimpoTable("semana")` y la semana pasada (con una guarda de que esa tabla es semanal). Su dirección sigue siendo `/agora?semana=pasada&sedes=todas`: el parámetro se llama `semana` porque es el del aviso ya hecho y probado. Un test de integración prueba que alguien con mucha Aura en el mes y ninguna en la semana cerrada no recibe nada. Del lado de la app, al abrir desde el aviso se pide `tabla=semana` explícita.
- **Alternativas:** (a) renombrar la dirección a `periodo=pasada`: toca un aviso ya terminado sin ganar nada; (b) que la app no mande la tabla y deje al servidor elegir la primera: si alguien reordena las tablas, el aviso diría "puesto 3 de la semana" y la app abriría otra.
- **D-29, "sin aviso al cerrar el mes":** no hay aviso mensual ni se agrega ninguna lógica al paso del tick.

### DP-41. "Mes pasado" se calcula en el momento

- **Qué se hace:** igual que DP-7 con la semana pasada, el mes pasado se arma al pedirlo, con las mismas reglas de hoy.
- **Efecto:** quien se oculta el día 3 desaparece también del mes pasado y los puestos de los demás suben. Con el mes, ese efecto dura hasta 30 días en lugar de 7. Quien se queda sin plan, igual.
- **Alternativa:** guardar una foto al cerrar el mes: tabla nueva y peor para la privacidad (el oculto seguiría figurando).

### DP-42. Misma función de filtro, misma suma, mismo servicio; no se renombra nada

- **Qué se hace:** `mes` reusa `weekFilter` (una sola definición de qué Aura cuenta: si cambia la lista cerrada, cambia en las dos) y `weeklyAuraTotals` (solo mira `{ from, to }`). No se renombran `weekFilter` ni `weeklyAuraTotals`: las exenciones de `lint:tenant` están en comentarios pegados al código y renombrar toca tests verdes sin ganar nada.
- **Alternativa:** un filtro propio para el mes. Permitiría que difieran, y D-29 dice "lo mismo que la semanal".

### DP-43. Cambiar de tabla conserva el período elegido y la sede

- **Qué se hace:** `esta` y `pasada` valen en los dos tipos, así que quien está en "Semana pasada" y toca "Aura del mes" pasa a "Mes pasado", con la misma sede. Es lo que ya decía el UI-SPEC para la semana.
- **Alternativa:** volver a "esta" al cambiar de tabla. Más predecible para quien no se fija, y obliga a tocar la flecha para volver adonde estaba.

### DP-44. No se agrega otro índice: se mide

- **Qué hay:** el mes suma unas cuatro veces más filas que la semana con la misma consulta y el mismo índice (`tenant_id`, `created_at`). `source_type` no está en el índice: MySQL lee cada fila del rango para filtrar, y agrupa en una tabla temporal. Además, `olimpoMemberRows` recibe los ids de todos los que sumaron: con el mes son casi todos los alumnos activos del país, así que el recorte por ids rinde mucho menos que con la semana. El resultado no cambia, el costo sí.
- **Qué se hace:** el plan 22 mide la consulta con unas 40.000 filas de prueba (semana contra mes, con `EXPLAIN`) y lo anota. Con los datos de producción NO se midió (pide entrar al servidor, y para eso hace falta el OK de Franco).
- **Alternativas si hace falta:** un índice cubriente (`tenant_id`, `created_at`, `source_type`, `user_id`, `amount`): una migración más sobre una tabla grande, en un MySQL compartido con producción (como la 0368, con aviso previo); o guardar la lista del mes unos minutos en el servidor.

### DP-45. Con tres tablas el control se desliza y los nombres no se achican

- **Qué hay:** por la cuenta de ancho (≈ 403 px necesarios contra 328 útiles a 360), las tres no entran juntas ni a 360 ni a 390. El UI-SPEC ya dibujaba ese caso ("3 o más: se desliza, con el siguiente botón asomando"): a 360 el tercero asoma ≈ 60 px, a 320 ≈ 20.
- **Alternativas:** tres botones iguales con nombres cortos (el nombre lo manda el servidor, hasta 18 caracteres: contradice D-10) o un selector desplegable (otro control que nadie dibujó). Es una cuenta y no una medida: el UAT lo mira en un teléfono.

### DP-46. El plan 22 se ejecuta antes del 14

- **Qué se hace:** se numeró 22 (los planes 14 a 21 conservan su número y sus referencias cruzadas), depende del 13 y corre antes del 14. Los planes 14 a 21 pasan una "wave" más; el 14 depende del 22 y el 21 del 20 y del 22.
- **Alternativa:** renumerar los planes de la app (14 pasaría a 15, y así hasta el 22). Habría tocado todas las referencias cruzadas y los nombres de los SUMMARY que los planes citan.

---

## Método

### DP-30. Veintiún planes, en este orden (más el 22 de D-29, ver DP-46)

01 línea de base · 02 a 04 Olimpo en la API (reglas, datos, ruta) · 05 a 07 encuentros por país (país
guardado y alta; lado del alumno; panel sin sedes convocadas y avisos) · 08 marca de visto y conteo de nuevos ·
09 encuentros pasados · 10 armado de un encuentro por lotes · 11 lista de próximos · 12 aviso del lunes ·
13 panel · 14 base de la app · 15 tarjeta del encuentro · 16 fila, pasados y página de Ágora · 17 controles del
Olimpo · 18 lista y panel del Olimpo · 19 punto de aviso y barra · 20 apertura desde la notificación ·
21 verificación y UAT.

La consigna sugería entre 12 y 16. Quedaron 21 porque sacar las sedes convocadas se partió en tres pasos
que dejan todos los tests en verde después de cada uno (primero se guarda el país, después el alumno pasa
a mirar el país, y recién al final el panel deja de mandar las sedes), y porque la revisión del verificador
partió tres planes que eran demasiado grandes (marca de visto y pasados; refactor del armado y lista; tarjeta
y fila de Ágora). Cada plan lleva 1 a 3 tareas.

La API va entera antes que la app para que cada pantalla se escriba contra respuestas ya probadas.

Reparto de lo que suma al manifiesto de rutas (624 → 629): plan 04 suma 1, plan 08 suma 2, plan 09 suma 1,
plan 11 suma 1. Migraciones: 0368 en el plan 03, 0369 en el plan 05, 0370 en el plan 08.

### DP-31. Primero se anota qué fallaba antes

El plan 01 corre sin cambios los siete archivos de integración que la fase va a tocar y anota qué casos ya
estaban en rojo en esta máquina. También comprueba que la 220.1 dejó lo que esta fase da por hecho. Si no
está, se frena.

### DP-32. Tests del panel con el vitest de la app

El panel no tiene vitest. Sus tests de lógica se corren con el de la app y una configuración temporal fuera
del repo, sin instalar nada (ya se hizo así en la 219).

### DP-33. Riesgo al juntar con master

`origin/master` tiene cambios que esta rama no tiene: la migración 0366, los tests de integración con base
plantilla y posibles rutas nuevas. Al traer master a la rama hay que revisar a mano el número de entradas
del manifiesto de rutas (esta fase lo lleva de 624 a 629) y `gift-service.ts`. No es de esta fase.

---

### DP-34. Primero la suma de la semana, después la visibilidad solo de quienes sumaron

- **Qué se hace:** el Olimpo suma primero lo que ganó cada alumno en la semana (con el índice de la 0368) y
  recién después pregunta quién de esos puede figurar (`olimpoMemberRows` con la lista de ids). La lista final
  es la intersección: la compuerta de privacidad.
- **Alternativa:** leer a todos los alumnos activos del país en cada pedido y cruzar después. Más simple, y
  más lento cada vez que alguien abre Ágora.
- **Quien mira y no sumó nada:** no necesita estar en la lista de ids: su fila propia dice "sin Aura" y el
  acceso se decide aparte (`olimpoAccess`).

### DP-35. Una sola definición de "quien mira" y de la reversa de asistencia

- `loadMemberViewer` (plan 06) reemplaza a los dos `select` que armaban "quién mira" en Mi Templo y en anotarse;
  los planes 08 a 11 la reusan.
- `ATTENDANCE_REVERSAL_REFERENCE` (plan 02) es el único lugar donde está escrito `attendance_reversal` en
  `src/`: la asistencia, las etiquetas de movimientos y el Olimpo la importan.

## Lo que el código contradice o hace más caro de lo que suponían el CONTEXT y el UI-SPEC

| Qué se suponía | Qué hay | Qué se hizo |
|---|---|---|
| "Probablemente no lleva migración" | El libro de Aura no tiene índice por fecha, los encuentros no guardan país y no hay marca de "visto" | Tres migraciones chicas (DP-2) |
| Sacar las sedes convocadas es sacar un campo del panel | Lo leen cinco archivos de la API, nueve archivos de test, el recorte de lo que ve un administrador de sede, la zona horaria de la fecha y la audiencia de tres avisos | Tres planes enteros (05, 06 y 07) |
| Listar encuentros es repetir la tarjeta de Mi Templo | Cada tarjeta cuesta 8 a 10 consultas | Se reescribe cómo se arma un encuentro (DP-18) |
| La asistencia anulada resta | Solo si la anulación dejó movimiento (DP-4) | Se deja anotado |
| El Olimpo tiene gente en los dos países | En España nadie aparece por defecto | Estados vacíos; se deja anotado (DP-21) |
| Solo alumnos en Ágora | La regla de acceso deja ver el Olimpo al equipo, y encuentros no | Se respeta lo que hay (DP-20) |
| "Nuevo" dura mientras el alumno está en Ágora | Volver de la página de un encuentro recarga la lista | Se deja anotado (DP-23) |
| El aviso se manda con una tarea nueva | Una tarea nueva dispara un control de tenancy; ya hay pasos dentro del proceso de 5 minutos | Paso del proceso existente (DP-15) |
| Sumar la tercera tabla es sumar un elemento a la lista (D-10) | La API y la ruta daban por sabido que el período es la semana (`weeks`, `semana`, `monday`), y la suma del mes lee unas cuatro veces más filas | Un plan de API (22) y retoques a los planes 14, 17, 18, 20 y 21 (DP-36, DP-44) |

## Lo que se verificó y lo que se supuso

**Verificado leyendo el código (worktree `et-comunidad-2`, HEAD `58567acda`):** cada lugar que escribe en el
libro de Aura y con qué tipo y referencia; cómo se guarda la reversa de una asistencia y qué pasa sin saldo;
los índices del libro; la regla de acceso al Olimpo y la de visibilidad; que `getViewerCommunityState` no
devuelve la zona horaria; cómo arma hoy un encuentro `buildView` y cuántas consultas hace; todos los lugares
que leen las sedes convocadas; el alta y la edición del panel y sus schemas; el recorte de `admin_sede`; la
audiencia de los avisos de encuentros; los pasos del proceso de 5 minutos; cómo se encola un aviso suelto y
la clave que evita duplicados en la bandeja; la tabla de ajustes del gimnasio; el número de entradas del
manifiesto (624); la barra de la app, el store de encuentros, las acciones, la tarjeta, la apertura de
notificaciones y el arranque de sesión del layout; el paso "Para quiénes" del panel; los números de
migración en la rama, master, staging y los demás worktrees.

**D-29 (tabla mensual), verificado leyendo el código ya ejecutado (HEAD `ca9a2cfb0`):** `olimpo-tables.ts`, `olimpo-week.ts`, `olimpo-totals.ts`, `olimpo-service.ts`, `olimpo-schemas.ts`, `olimpo-push.ts` y los tests unitarios y de integración que afirman `weeks`, `semana` y `selected.week`; que `weeklyAuraTotals` solo mira `{ from, to }` y sirve para un mes; que `weekFilter` no suma ningún `sql` nuevo si se reusa; que `ENTRADAS_BASELINE` vale 629; y que la app no llama a la ruta del Olimpo. No se verificó el volumen real del libro de Aura en producción.

**Supuesto, sin poder comprobarlo:**

- Que la 220.1 quede ejecutada como dicen sus planes (el plan 01 lo comprueba).
- Que `origin/master` y `origin/staging` locales estén al día (no se hizo `git fetch`).
- Que MySQL acepte pedir el plan de la consulta desde un test (si no, el plan 03 comprueba el índice de otra
  forma y lo anota).
- Que se pueda contar las consultas de un pedido espiando la conexión de test (si no, el plan 11 lo anota).
- Que las reservas de una clase ya pasada se cuenten igual que antes de empezar (DP-19).
- Que nadie pueda darse de baja de un encuentro después de empezado (de eso depende que "anotados" de un
  pasado sea el número de cuando empezó; el plan 09 lo comprueba).
- Todo lo visual: nadie vio Ágora en un navegador ni en un teléfono. Los anchos son cuentas, no medidas.
