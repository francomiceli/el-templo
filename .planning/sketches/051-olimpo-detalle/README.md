---
sketch: 051
name: olimpo-detalle
question: "¿Cómo es el detalle del Olimpo (/agora/olimpo) con cuatro tablas, sin navegar hacia atrás en el tiempo, con podio y fondo propio: el terracota de la tarjeta de Sunión hecho pantalla con el podio en columnas (A · La columnata), la tarjeta oscura premium con medallones y laurel (B · La noche del Olimpo) o mármol claro con los tres primeros grabados en losas (C · La estela)?"
winner: "D · Los laureles (elegida por Franco el 2026-12-02): los medallones y el laurel de la B sobre el terracota y la foto de la A, con el podio alineado. Nombres: se sigue con el juego 1 (Sumada / Recibida × Semana / Mes), sin confirmar. Plan en IMPLEMENTACION.md"
tags: [app, agora, olimpo, podio, tablas, nombres, controles, aviso-del-lunes, microcopy, uat-comunidad-2]
---

# Sketch 051: el detalle del Olimpo

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/051-olimpo-detalle/index.html`

Arriba del HTML se elige la dirección (A, B, C, la elegida D, o las tres primeras juntas), el ancho (360, 390, 412), el juego de nombres y el estado. Los dos selectores y la sede **funcionan** dentro del teléfono (en el estado "Tabla normal" cambian entre las cuatro tablas).

## Lo que Franco ya decidió (y cómo quedó en el sketch)

| Decisión | En el sketch |
|---|---|
| Orden: total semana, total mes, recibida semana, recibida mes | Dos selectores: el primero elige total o recibida, el segundo semana o mes. Lo primero de cada selector es total y semana, y esa es la tabla que el servidor elige si no se le pide otra. Al entrar desde la portada hoy se abre la tabla del mes, que es la que muestra la tarjeta: si eso sigue así es la decisión 5 de IMPLEMENTACION.md. En la API el orden de la lista es el de Franco |
| Sin el título "Olimpo" adentro | No está. Queda solo para el lector de pantalla |
| Sin navegar hacia atrás en el tiempo | No hay flechas. Un texto chico: "ESTA SEMANA · CIERRA EL DOMINGO" |
| Podio y fondo propio | Todas las direcciones tienen podio y un fondo que no es el de la app. Elegida: D (medallones con laurel sobre el terracota de Sunión) |
| Nombres nuevos | Tres juegos completos, abajo |

## 1. Antes de dibujar

### (a) Qué tiene que provocar cada tabla

| Tabla | Qué premia | Qué tiene que provocar |
|---|---|---|
| Total · semana | Aparecer esta semana | "Si voy hoy, entro." Arranca de cero cada lunes: cualquiera llega. Es la tabla de la puerta abierta |
| Total · mes | No aflojar | "No corto ahora." Acá gana el que sostuvo, no el que tuvo una buena semana |
| Recibida · semana | Que otros te elijan | "Le regalo Aura a alguien." No se puede subir por cuenta propia: lo único que el que mira puede hacer es dar. Por eso la invitación de esta tabla es a regalar |
| Recibida · mes | Ser alguien que suma a los demás | Orgullo y pertenencia: a quién eligió El Templo este mes. Es la más parecida a un reconocimiento |

Consecuencia para el diseño: la bajada de cada tabla dice **qué cuenta** en una línea, y cuando la recibida tiene lugares libres en el podio el texto invita a regalar, no a entrenar.

### (b) La forma real de los datos

**No la sé: no hay datos locales y no entré a producción.** La base de tests tiene 0 movimientos de Aura.

Dejé la consulta de solo lectura en `consulta-forma-de-las-cuatro-tablas.sql`. Extiende la del sketch 048 a las cuatro tablas. Para cada país, período, tabla y sede devuelve:

- cuánta gente tiene Aura;
- el Aura de las filas 1, 2, 3 y 10;
- cuántos empatan en el 1.º, en el 2.º y en el 3.º;
- cuánta gente hay que meter en un podio de tres lugares, y cómo lo dibujaría este sketch ("tres de a uno", "grupo en el 3.º", "faltan lugares");
- en las tablas de recibida, qué porcentaje de la gente de la total aparece (qué tan vacía queda).

Viene cargada con cuatro períodos: la semana cerrada del 23 al 29 de noviembre, la semana en curso, noviembre entero y diciembre en curso. La probé contra las tres bases plantilla de tests locales (la más nueva con la migración 0371): **corre sin error, pero sin datos**, así que valida la sintaxis y las columnas, no los resultados. Correrla en producción es decisión de Franco.

Mientras tanto diseñé para lo probable:

- **Muchos empates.** El Aura se suma de a poco, así que el lunes y el martes casi todos tienen lo mismo. El podio no inventa un orden: si un puesto no entra entero en los tres lugares, va como grupo (tres caras y "y 13 más"). Si todos empatan en el 1.º, hay una sola pieza: "35 comparten el 1.º".
- **Recibida con poca gente.** Con una o dos personas el podio muestra los lugares libres y la frase invita a regalar Aura.
- **Vacía.** El lunes temprano, o una sede sin nadie.

Si la consulta muestra otra cosa (por ejemplo, que la recibida semanal casi siempre tiene menos de tres personas), lo que cambia está anotado en "Decisiones para Franco" de IMPLEMENTACION.md.

### (c) Inventario de controles de la vista de hoy

Medido sobre la pantalla real (la maqueta con datos falsos montó Ágora de verdad; después la borré). Captura: `capturas/antes-hoy-360-390-412-vacia-y-empates.webp`.

| # | Control | Cantidad |
|---|---|---|
| 1 | Volver a Ágora | 1 |
| 2 | Flechas de período (una siempre está apagada) | 2 |
| 3 | Pestañas de tabla | 3 |
| 4 | Sedes | 2 con plan de una sede; una por sede más "Todas las sedes" con plan de todas |
| 5 | La "i" (cómo se arma) | 1 |
| 6 | "Ver la semana pasada" (solo con la tabla vacía) | 0 o 1 |
| | **Total** | **9** (10 con la tabla vacía; más con plan de todas las sedes) |

Otras tres cosas que se ven en la captura:

- A 360 las pestañas ya no entran: "Aura de la semana" queda cortada ("ura de la semana"). Con una cuarta pestaña, una entera queda escondida.
- Los controles ocupan casi la mitad de la pantalla antes de la primera fila.
- Sin desplazar se ven 6 filas. Quien está fuera de los 10 no ve su fila.

### (d) Cómo lo resuelven otros

Lo escribo de lo que conozco de esos productos; no lo verifiqué hoy contra las apps.

| Producto | Podio | Tu fila | Cierre del período | Lección |
|---|---|---|---|---|
| Duolingo (ligas) | No hay podio mientras corre: una sola lista con líneas que marcan quién sube y quién baja | Resaltada, y la lista se abre parada en vos | Un contador arriba ("quedan 2 días"). El resultado aparece **una vez**, como pantalla propia, al abrir la app | El cierre es un momento que se muestra, no un lugar al que se navega |
| Strava (segmentos) | Corona solo para el 1.º | Tu resultado va fijo arriba aunque estés 4.000.º | No cierra. Los filtros (todos, a quienes sigo, este año) son chips chicos | Dos méritos distintos llevan **nombre propio** (el más rápido y la "leyenda local", que es el que más veces lo hizo), no un filtro más. Y tu fila siempre está a la vista |
| Apple Fitness (competencias) | Son dos personas: dos números grandes enfrentados | Siempre ves tu número y la diferencia con el otro | Dice cuántos días faltan. Al terminar queda una tarjeta quieta con el resultado y una medalla | Mostrar siempre cuánto falta y a cuánto estás |

Lo que tomé: la pieza quieta del cierre (Duolingo, Apple), tu fila pegada abajo con la distancia al puesto de arriba (Strava, Apple), el texto de cuándo cierra (Duolingo, Apple) y nombres propios para cada mérito (Strava).

## 2. Nombres

Regla: cada nombre dice siempre los dos ejes, **qué × cuándo**, de la misma forma. Los de hoy no la cumplen ("Aura de la semana" y "Aura del mes" dicen cuándo y no qué; "Aura recibida" dice qué y no cuándo).

| | Total · semana | Total · mes | Recibida · semana | Recibida · mes |
|---|---|---|---|---|
| **Juego 1 · Los verbos de la app** (recomendado) | Aura sumada · semana | Aura sumada · mes | Aura recibida · semana | Aura recibida · mes |
| **Juego 2 · Lo que premia** | Constancia de la semana | Constancia del mes | Respeto de la semana | Respeto del mes |
| **Juego 3 · El monte** | Cumbre de la semana | Cumbre del mes | Elegidos de la semana | Elegidos del mes |

En los selectores va la palabra sola: **Sumada / Recibida** (o Constancia / Respeto, o Cumbre / Elegidos) y **Semana / Mes**. Los tres juegos entran a 360 (`capturas/nombres-tres-juegos-360-y-hoja-de-sedes.webp`).

De dónde sale cada palabra:

- **Sumada, recibida.** Son los verbos que la app ya usa para el Aura: "sumá Aura", "Tu Aura suma en Mario Bravo", "regalar Aura", "la que te dieron".
- **Respeto.** Era una de las tres reacciones del documento Ágora de 2025 (Respeto, Fuerza, Inspiración). Material viejo: sirve como palabra, no como diseño.
- **Constancia, Cumbre, Elegidos.** Son mías, no salen de ninguna fuente de El Templo. "Cumbre" la usé en el sketch 048 (variante B).

**Recomiendo el juego 1.** Es el único que se entiende sin explicación y el único que conserva la palabra Aura, que es la del relato. Los juegos 2 y 3 tienen más carácter, pero obligan a aprender que "Respeto" o "Elegidos" quiere decir Aura que te regalaron, y la prueba de abajo pide justamente que eso se entienda solo. Riesgo del juego 1: "sumada" incluye la recibida; lo aclara la bajada ("Toda el Aura: clases, entrenamientos, encuentros y la que te regalan").

Una mezcla posible: juego 1 en los selectores y las palabras del juego 2 en la bajada ("Sumada: premia la constancia").

## 3. Controles

**Modelo propuesto:** dos selectores chicos en una fila (qué y cuándo) y la sede en un solo control arriba a la derecha, que abre una hoja con la lista.

| | Hoy (3 tablas) | Hoy + la cuarta pestaña | Propuesto |
|---|---|---|---|
| Volver | 1 | 1 | 1 |
| Período | 2 flechas | 2 flechas | 0 (texto) |
| Tabla | 3 pestañas | 4 pestañas (no entran a 360) | 2 + 2 |
| Sede | 2 (o una por sede + 1) | 2 (o una por sede + 1) | 1 (abre una hoja) |
| "i" | 1 | 1 | 1 |
| Enlace del lunes | 0 o 1 | 0 o 1 | 0 |
| **Total** | **9 a 10** (más con plan de todas las sedes) | **10 a 11** | **7 siempre** |
| Decisiones para llegar a una tabla | 1 entre 3 + flecha | 1 entre 4 + flecha | 2 de sí o no |
| Sin desplazar a 360 | 6 filas | 6 filas | 8 puestos (3 del podio + 5 filas) |
| Tu fila, fuera de los 10 | No se ve sin desplazar | No se ve | Pegada abajo, siempre a la vista |

El cartel de quien no participa tiene 2 controles (volver y "Ir a mi Perfil").

**Qué pasa con las sedes.** Hoy son pills en una fila que se desliza. Propongo un solo botón con el nombre de la sede ("Mario Bravo ▾") que abre una hoja con las opciones. Sirve igual con dos opciones que con muchas, y saca una fila entera de controles. Cuesta un toque más para cambiar de sede. La alternativa (dejar las pills como están, debajo de los selectores) está en "Decisiones para Franco".

## 4. El tiempo, sin navegar

**El texto chico.** "ESTA SEMANA · CIERRA EL DOMINGO" o "DICIEMBRE · CIERRA EL 31". Si la tabla está vacía: "ESTA SEMANA · RECIÉN EMPIEZA". Las fechas las manda el servidor; la app no calcula ninguna.

**La pieza quieta: "Así terminó la semana pasada".** Los tres primeros de la semana cerrada, las fechas y tu resultado ("Terminaste 12.º con 14 ✦"). No tiene flechas ni enlaces: no es un control. Aparece en dos casos, y solo en esos:

1. **La tabla de ahora está vacía** (el lunes temprano; el día 1 en las del mes, con "Así terminó noviembre"). Va primero, y abajo la invitación: "Esta semana todavía no hay nadie. Tu próxima clase te deja 1.º en Mario Bravo."
2. **Se llega por el aviso del lunes** ("Llegaste al Olimpo"). Va primero y con tu puesto en grande: "Terminaste 3.º entre todas las sedes, con 29 ✦", que es lo mismo que dice el aviso. Abajo, bajo el rótulo "ESTA SEMANA", la tabla en curso.

El caso 2 hace falta porque el aviso sale el lunes a las 10: a esa hora la semana nueva ya tiene gente de las clases de la mañana, y si la pantalla abriera en la tabla de ahora el puesto del aviso no estaría en ningún lado.

**Compatibilidad con la app 1.9.9 de las tiendas.** No se toca nada del servidor que esa app use:

- El aviso sigue mandando `/agora?semana=pasada&sedes=todas`. La 1.9.9 lo valida con una expresión exacta: cualquier cambio en esa dirección lo rompería.
- La API sigue aceptando `periodo=pasada`. La 1.9.9 lo usa para sus flechas y la app nueva lo usa para la pieza quieta.
- La 1.9.9 dibuja las tablas que le manda el servidor: va a mostrar cuatro pestañas, en el orden nuevo y con los nombres nuevos, sin tocarla.

## 5. Las direcciones

**Elegida (Franco, 2026-12-02): D · Los laureles.** Es la mezcla que pidió al ver las tres: el podio de la B sobre el terracota de la A. Está al final de esta sección, con lo que se corrigió.

Todas comparten estructura, controles, textos y reglas. Cambia el material, el fondo y la forma del podio. Las tres juntas: `capturas/tres-direcciones-390.webp`.

### A · La columnata (era mi recomendada)

El terracota de la tarjeta de Sunión, con la misma foto y el mismo velo, sigue en toda la pantalla: se toca la tarjeta y la tarjeta se abre. El podio son **tres columnas del templo**, con capitel y estrías, y la altura la da el puesto. La lista va sobre el mismo terracota, más oscuro. Tu fila, cuando estás fuera de los 10, es una ficha crema pegada abajo.

Capturas: `A-normal-360-390-412`, `A-estados-1…`, `A-estados-2…`, `A-estados-3…`, `A-360-dificiles`, `A-412-dificiles`.

### B · La noche del Olimpo

La tarjeta oscura premium (la de los pop-ups) hecha pantalla. El podio son **medallones**: el primero más grande y con laurel, y una línea luminosa debajo. Los selectores encendidos van en terracota. Es la más ceremonial y la que más se despega del resto de la app.

### C · La estela

Mármol claro con la foto de Sunión como marca de agua. Los tres primeros van **grabados en losas**: una grande para el 1.º y dos chicas debajo. No hay alturas: se lee de arriba hacia abajo, y los empates se acomodan solos. Es la más tranquila y la más parecida a lo de hoy.

### D · Los laureles (elegida)

El fondo, la foto, el velo, los selectores, la lista, tu ficha y la pieza quieta son los de la **A**. El podio es el de la **B**: medallones, el primero más grande y con laurel, y la línea luminosa debajo. No hay columnas ni piso.

**La corrección de Franco: "a veces el 2 parece más arriba que el 1".** Tenía razón. En la B cada lugar colgaba desde arriba con un escalón distinto (el 2.º 30 px más abajo, el 3.º 42 px) y, como el medallón del 1.º es más alto, el nombre y el número del 2.º terminaban **más arriba** que los del 1.º. Ahora la regla es una sola:

- Todo **apoya en las mismas líneas**: los rótulos de puesto (1.º, 2.º, 3.º) en un renglón, los nombres en otro y los números de Aura en otro.
- El 1.º es más grande, entonces sobresale **hacia arriba** y nada más.
- El 2.º y el 3.º van a la **misma altura**. El orden lo dicen el rótulo y el lado (2.º a la izquierda, 3.º a la derecha), no un escalón.
- Vale igual con empates, con el grupo ("Lucía y 13 más"), con lugares libres y en el cartel. La B quedó corregida con la misma regla.

Dos ajustes que salieron de medir:

- Detrás del podio va una **penumbra**, no el brillo de la B. Con el brillo, el dorado del Aura sobre la foto daba 3,3:1; con la penumbra da 5,6:1 o más.
- Un filete oscuro separa la cara del 1.º de su laurel, porque los dos son marfil y se pegaban.

Capturas: `D-normal-360-390-412`, `D-estados-1…`, `D-estados-2…`, `D-estados-3…`, `D-360-dificiles`, `D-412-dificiles`.

### Cuál recomendaba yo y por qué (antes de la elección)

**La A.** Es la única que continúa lo que el alumno acaba de tocar, las columnas del podio repiten las de la foto, y es la que más distinta se ve de la pantalla de hoy sin salir de la marca. La B es más vistosa pero corta con la portada (de terracota a negro). La C es la de menor riesgo, y también la que menos cumple "le falta un nivel de diseño".

Costo de la A: el texto va sobre color y sobre una foto en toda la pantalla, así que cada texto nuevo hay que medirlo. Hoy pasan todos con margen (abajo).

### Estados (los mismos en todas)

| Estado | Qué hace el diseño |
|---|---|
| Tabla normal | Podio de tres y lista desde el 4.º |
| Empate en el 1.º | Dos lugares iguales con "1.º"; el 2.º no existe y no se inventa |
| Empate de 3 o más en el 3.º | El 3.º va como grupo: tres caras y "Lucía y 13 más". La lista empieza en el 3.º, con todos los nombres |
| Todos empatan | Una sola pieza: "35 comparten el 1.º" |
| Solo 1 o 2 personas | Los lugares libres se ven ("Libre"). En recibida: "Hay lugar en el podio. Regalá Aura: quien la recibe sube acá." |
| Lunes | La pieza quieta primero; abajo, la invitación |
| Llega por el aviso | La pieza quieta primero con tu puesto; abajo, "ESTA SEMANA" y la tabla |
| Sede vacía | "Esta semana todavía no hay nadie. Tu próxima clase te deja 1.º en Av. Diagonal." |
| Vos, 1.º | Tu lugar del podio dice "Vos" con doble aro. Debajo: "Vas primero. Le llevás 3 de Aura a quien te sigue." |
| Fuera de los 10 | Tu fila pegada abajo: "34.º · Vos · con 2 más · A 1 de Aura del puesto de arriba" |
| Oculto | El cartel de hoy, con el podio vacío de fondo como dibujo. Ningún nombre |
| Movimiento reducido | El podio aparece quieto (sin la subida de medio segundo) |
| Hoja de sedes | La lista de sedes en una hoja clara |

**La regla del podio** es una sola para todas. Hay tres lugares y se recorre cada puesto en el orden que manda el servidor: si todos los de ese puesto entran en los lugares que quedan, van uno por uno; si no entran, ese puesto va como grupo, el podio termina ahí y la lista empieza en ese puesto. La app no calcula ningún puesto.

## 6. Qué verifiqué

Con máquina (no es mi opinión):

- **Capturas** de las tres direcciones a 360, 390 y 412, miradas una por una. En el camino corregí: mi fila tapada por su propia foto, el laurel mal armado, un nombre cortado en las losas a 360, "35 comparten el 1.º" cortado, tu fila 2 px más ancha que la pantalla a 360. También pasé las caras a los tamaños que la app ya tiene (28, 32, 40, 52 y 64), para que el sketch no prometa algo que hoy no se puede dibujar.
- **Desbordes y textos cortados:** 280 teléfonos (4 direcciones × 14 estados × 3 anchos, más los juegos de nombres 2 y 3 a 360). 0 elementos fuera de la pantalla y 0 textos cortados. La B se volvió a revisar entera después de alinear el podio.
- **Controles:** 7 en todos los estados y 2 en el cartel, contados por el propio HTML.
- **Contraste**, medido sobre la captura real y no sobre el color declarado: se captura la pantalla sin el texto y se mira el fondo que queda detrás de cada texto. 13 estados por dirección a 390, y 5 estados más a 360 y a 412. **Ningún texto baja de 4,5:1.** Los más justos a 390:

| Dirección | Mínimo | Dónde |
|---|---|---|
| A | 5,69:1 | La bajada sobre la foto. La invitación de la tabla vacía: 5,75 |
| B | 4,76:1 | El selector apagado ("Mes"). Tu ficha: 4,85 a 5,10 |
| C | 5,12:1 | El selector apagado. El resto, de 5,4 para arriba |
| **D (elegida)** | 5,69:1 | La bajada sobre la foto, igual que la A. El Aura del podio, 5,6 o más |

  A 360 los mínimos son 5,69 (A), 4,72 (B), 5,17 (C) y 5,69 (D). A 412: 5,70 (A), 4,79 (B), 5,17 (C) y 5,70 (D). La D se midió en los 13 estados a los tres anchos. La primera medición de la A dio 4,55 a 412 (la foto se recorta distinto y quedaba más clara detrás de la bajada): oscurecí un poco el velo para tener margen y volví a medir.

  El número es el del 5 % de puntos más desfavorables detrás de cada texto, para no contar el borde de un botón como si fuera fondo. El Aura del podio de la A da 5,6:1 o más.
- **Movimiento reducido:** el navegador informa la animación `ol-rise` en el estado normal y ninguna en el reducido, en las cuatro.
- **La consulta SQL** corre sin error contra las tres bases plantilla de tests.

Lo que **no** verifiqué:

- Los datos reales (la consulta está sin correr).
- La pantalla en un teléfono de verdad. El sketch es HTML; la foto de fondo y la fila pegada abajo hay que verlas en iPhone.
- El contraste con fotos reales de perfil detrás (los avatares del sketch son dibujos) ni en una pantalla con brillo bajo.
- La prueba con cinco alumnos.

## 7. Prueba para cinco alumnos

**Pregunta:** "¿Qué diferencia hay entre estas tablas?"

**Cómo.** Por escrito (WhatsApp sirve). A cada uno se le mandan dos capturas de la dirección elegida a 360, sin explicar nada: una con "Sumada" marcada y otra con "Recibida" marcada. Después, la pregunta, tal cual. No se repregunta ni se ayuda.

**A quién.** Cinco alumnos que no hayan visto el Olimpo de la 1.9.9 o que lo hayan abierto poco. Mejor si no son todos de la misma sede.

**Éxito.** Al menos 4 de 5 explican con sus palabras que una cuenta toda el Aura y la otra solo la que te regalaron (vale "la que te dan los demás", "la que te dan los profes"). No hace falta que nombren la semana y el mes.

| Alumno | Qué escribió | ¿Explica total frente a recibida? |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |

**Si falla (3 o menos):**

- Si confunden "sumada" con "la que sumaste entrenando, sin los regalos": cambiar la bajada antes que el nombre ("Toda tu Aura, también la que te regalan").
- Si no entienden "recibida": probar "Regalada" o el juego 2.
- Si no vieron que hay dos selectores: es un problema de diseño, no de nombres. Probar con las etiquetas "Qué" y "Cuándo" arriba de cada uno.

**Segunda pregunta, opcional:** "¿Dónde estás vos?" con la captura de "Fuera de los 10". Éxito: señalan la ficha de abajo.

## Archivos

- `index.html`: el sketch.
- `IMPLEMENTACION.md`: el plan para la elegida (D), los textos exactos, el punto 6 (ningún texto de Ágora dice "alumno") y las decisiones para Franco.
- `consulta-forma-de-las-cuatro-tablas.sql`: solo lectura, sin correr en producción.
- `capturas/`: 27 imágenes (las 6 de la D son las de la dirección elegida; las de la B están rehechas con el podio alineado).
- `assets/`: tipografías, íconos y la foto reales de la app.
