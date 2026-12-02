---
sketch: 048
name: portada-de-agora
question: "¿Qué muestra Ágora apenas se abre para que invite a entrar, con los tres primeros del Aura del mes como adelanto y el detalle (sedes, períodos, tres tablas) a un toque: el templo de frente con los tres adentro (A · El frontón), el monte con los tres en la cumbre y vos en la ladera (B · La cumbre) o tu Aura del mes en grande con los tres en un friso (C · El marcador)?"
winner: "pendiente (recomendada: A · El frontón)"
tags: [app, agora, olimpo, encuentros, portada, comunidad-2, fase-221]
---

# Sketch 048: la portada de Ágora

Franco vio Ágora en el teléfono (2026-12-02): "se ven muchos botones y pills, le falta diseño como lo que tiene ahora el Oráculo, una presentación que invite a entrar; esa presentación podría tener un adelanto mostrando solo el top 3 del Aura del mes".

Este sketch no agrega funciones: reordena lo que ya existe en dos niveles. Una **portada** con un solo protagonista y, a un toque, el **detalle** que hoy está todo junto.

## Cómo verlo

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/048-portada-de-agora/index.html`

- Arriba se elige qué mirar (lo que hay hoy, A, B, C o los cuatro juntos), el ancho (360, 390, 412), la pantalla (portada, lo que se abre al tocar el Olimpo, lo que se abre al tocar los encuentros) y el estado (9).
- Debajo de cada teléfono hay una cuenta hecha por la página misma: cuántos controles se ven, cuáles, y si la pantalla entra entera.
- Las capturas ya sacadas están en `capturas/` (33 láminas, tres estados por lámina). La medición completa de los 108 teléfonos está en `medicion.json`.

## 1. Entender antes de dibujar

### a) Inventario de la pantalla de hoy

Leído del código (`AgoraPage.vue` y los componentes de `modules/agora/components/`), no de memoria. "Control" es todo lo que se puede tocar. La columna "cada cuánto" es mi criterio: Ágora todavía no salió a producción, así que no hay datos de uso.

| # | Pieza | Qué es | Para qué sirve | Cada cuánto se usa |
|---|-------|--------|----------------|--------------------|
| 1 | "Encuentros" + "2 próximos" | texto | decir qué es la fila | se lee siempre |
| 2 | Tarjeta del encuentro (toda la tarjeta) | **control** | abrir el encuentro | cuando hay uno nuevo: pocas veces al mes |
| 3 | Dentro de la tarjeta: "En 3 días", "Nuevo", hoja de fecha o foto, título, fecha y hora, sede, caritas y "23 van", Aura de fondo | 8 textos | decidir si voy | cuando hay uno nuevo |
| 4 | "Asisto" (o "Lista de espera" / "Ir a Reservas") | **control** | anotarse | una vez por encuentro |
| 5 | La fila se desliza (asoma la segunda tarjeta) | gesto | ver los demás encuentros | pocas veces |
| 6 | "Olimpo" | texto | título de la sección | se lee siempre |
| 7 | Flecha "período anterior" | **control** (selector) | ver la semana o el mes pasado | rara vez: sobre todo el lunes |
| 8 | "Esta semana · 14 al 20 de diciembre" | texto | decir qué período se mira | se lee siempre |
| 9 | Flecha "período siguiente" (apagada en el actual) | **control** (selector) | volver al período actual | rara vez |
| 10-12 | Tres pestañas: Aura de la semana, Aura recibida, Aura del mes | **3 controles** (selectores) | cambiar de tabla | a veces |
| 13-14 | Pills de sede: mi sede y "Todas las sedes" (el servidor puede mandar más) | **2 controles o más** (selectores) | cambiar de sede | a veces |
| 15 | "Clases, entrenamientos, encuentros y regalos" + botón "i" | texto + **control** (selector) | explicar cómo se arma la tabla | una vez, la primera |
| 16 | Lista: hasta 10 filas (puesto, foto, nombre, Aura) | texto, no se toca | ver quién va arriba | siempre: es lo que se viene a ver |
| 17 | "y 14 más con 2 de Aura" | texto | avisar que hay empate fuera de la lista | cuando hay empate |
| 18 | Fila propia "Vos · 34.º · 38" al pie de la lista (solo si no está ya entre las 10) | texto | ver mi puesto | siempre: es lo otro que se viene a ver |
| 19 | Lista vacía + "Ver la semana pasada" | texto + **control** | no dejar la tabla en blanco | principio de semana o de mes |
| 20 | Cartel (oculto, menor o sin plan): título, texto y un botón | texto + **control** | explicar por qué no se ve el Olimpo | siempre para quien no aparece |
| 21 | "Encuentros que ya pasaron": miniatura, nombre, fecha, "12 anotados" | texto, no se toca | mostrar que la comunidad se mueve | casi nunca |

**La cuenta** (medida en la réplica de hoy, ancho 360, alumno fuera de los 10 primeros, dos encuentros):

- **10 controles en la primera pantalla. 8 son selectores** (2 flechas, 3 pestañas, 2 pills de sede y la "i").
- Las dos cosas que el alumno viene a ver (quién va arriba y dónde está él) son las que peor quedan: **se ven 2 filas del Olimpo** y **la fila propia queda 793 px más abajo**.
- En toda la página hay 12 controles y 5 pills o pestañas, más la pill "Nuevo".
- Según el estado, la primera pantalla tiene entre 3 controles (alumno oculto) y 11 (tabla vacía, que suma "Ver la semana pasada").

**Mi objetivo para la primera pantalla: 4 controles como mucho, ningún selector, y que entre entera en 360 sin desplazar.** La portada de Oráculo tiene 3.

### b) A qué viene el alumno, de más a menos frecuente

Ordenado por criterio (sin datos de uso todavía; la prueba de 5 segundos de más abajo sirve para corregirlo).

1. **"¿Cómo vengo yo?"** Cada vez que entra, sobre todo después de una clase que le sumó Aura.
2. **"¿Quiénes van arriba en mi sede?"** Cada vez: es la curiosidad que trae a esta pantalla.
3. **"¿Hay un encuentro? Me anoto."** Pocas veces al mes, pero es la única tarea con una acción, y es la que prende el punto del botón Ágora.
4. Comparar con otra tabla, otra sede o el período pasado. A veces.
5. "¿Cómo se arma esto?" Una vez.
6. Ver encuentros que ya pasaron. Casi nunca.

Hoy la pantalla le da el mismo peso a las seis. Las tareas 4, 5 y 6 ocupan 8 de los 10 controles.

**La pregunta que responde la primera pantalla: "¿Quiénes van arriba este mes en mi sede, y dónde estoy yo?"** Si hay un encuentro próximo, además lo avisa en una sola línea con su botón. Todo lo demás espera un toque.

¿Por qué el mes y no la semana? Porque lo pidió Franco, y porque el mes aguanta mejor como portada: la semana se vacía cada lunes y la portada quedaría en blanco un día de cada siete. La tabla de la semana sigue existiendo adentro, igual que hoy.

### c) Qué hace que la portada de Oráculo funcione

Leído de `GuiaHomePage.vue` y `OraculoPlanCard.vue`:

1. **No tiene título visible.** El título existe solo para el lector de pantalla. Lo primero que se ve ya es contenido.
2. **Tres tarjetas y cada una es un solo botón.** El "botón" de adentro es un dibujo: se toca toda la tarjeta. Tres controles en total.
3. **Las tres tarjetas dicen lo mismo en el mismo orden:** un rótulo corto en mayúsculas, un título de 22 px en palabras del alumno ("Qué trabaja cada ejercicio"), una línea de texto y un botón lleno con un verbo.
4. **Cada tarjeta tiene su propio material:** terracota con datos vivos del alumno, oscura con la foto de las barras, blanca con la figura del cuerpo que asoma. Se distinguen sin leer.
5. **Las tarjetas se reparten el alto de la pantalla.** Si entra, no hay que desplazar.
6. **El orden es fijo para todos.**
7. **El único movimiento es un destello en el botón**, y se apaga si el teléfono pide menos movimiento.
8. **El punto de novedad aparece adentro de la tarjeta que lo causó**, calculado con la misma función que el punto de la barra: nunca se contradicen.

Ágora hoy cumple solo el punto 1. La propuesta lleva los otros siete.

## 2. Materia prima

### Captura real de hoy

**Pendiente para Franco.** `app-staging.eltemplo.org/agora` muestra la pantalla de ingreso y no inventé una cuenta. La columna "Hoy" del sketch es una réplica armada con las medidas y los textos del código. Con una sesión abierta en el teléfono, una captura de Ágora alcanza para compararla.

### ¿Alcanza la API para el adelanto?

**Casi. Falta un solo dato.**

Una sola llamada, `GET /api/members/aura/olimpo?tabla=mes&periodo=esta` (sin `sede`, el servidor usa la del alumno), ya devuelve:

- los tres primeros: `board.rows[0..2]` (puesto, nombre, inicial, foto, Aura), ya filtrados: sin ocultos, sin menores, sin alumnos sin plan;
- los empates: puesto compartido en cada fila y `board.cut` cuando no entran todos;
- el lugar del alumno aunque esté fuera de los 10: `board.me` con puesto, Aura y con cuántos empata;
- si puede ver el Olimpo y, si no, por qué: `access.reason` (`oculto`, `menor`, `sin_plan`).

**Lo que falta: "a cuánto estás del de arriba" cuando el alumno está fuera de los 10 que se muestran.** Entre los 10 se calcula con las filas que ya llegan. Fuera de los 10, el Aura del puesto de arriba no viaja.

Dato exacto a agregar: `board.me.above: { rank: number, aura: number } | null`, el puesto distinto inmediatamente superior al del alumno. Es `null` si va primero o si no tiene Aura. Se calcula en `rankOlimpo` (`el-templo-api/src/modules/aura/olimpo-rank.ts`), que ya tiene la lista completa ordenada. Hay que declararlo en `OlimpoMeView` (`olimpo-service.ts`) y en `meSchema` (`olimpo-schemas.ts`, que rechaza campos no declarados), con sus casos en `test/unit/olimpo-rank.test.ts`.

Solo la dirección C pide un dato más: el Aura del mes de un alumno oculto, que esta respuesta no trae.

### Forma real de los datos

**Sin vía local.** La base local tiene 13 movimientos de Aura y le faltan columnas. Dejé la consulta de solo lectura en `consulta-forma-del-aura-del-mes.sql` (probada contra la base de tests: corre sin error). Por país y por sede devuelve: cuántos alumnos tienen Aura en el mes, el Aura de los puestos 1 a 5 y 10, la distancia entre el 3.º y el 4.º, cuántos comparten el 1.º y cuántos alumnos hay en los puestos 1 a 3.

Qué espero ver, y es una **estimación, no una medición**: una clase da 5 de Aura; un alumno constante va 3 a 5 veces por semana; los de arriba deberían cerrar el mes entre 80 y 130 de Aura, separados por pocos puntos, con empates frecuentes los primeros días. Por eso el sketch dibuja los empates y el día 2 del mes. Si la consulta muestra otra cosa, lo que cambia es el texto de "tu lugar", no el armado.

## 3. La propuesta común a las tres direcciones

**Portada → un toque → detalle.**

| En la portada | Detrás de un toque |
|---------------|--------------------|
| Los tres primeros del mes en mi sede | La lista de 10, las tres tablas, las sedes, los períodos y la "i" (pantalla "Olimpo") |
| Mi lugar y a cuánto estoy del de arriba | |
| El próximo encuentro en una línea, con "Asisto" | Todos los encuentros y los que ya pasaron (pantalla "Encuentros") |

**Los 4 controles:** la puerta del Olimpo (toda la tarjeta), abrir el encuentro, "Asisto" y "Ver los 2 encuentros". Con un solo encuentro quedan 3. Sin encuentros, 2.

"Asisto" queda en la portada a propósito: es la única acción de Ágora y sacarla obliga a un toque más. Su aspecto no es de este sketch (lo decide el 047).

**"Tu lugar", estado por estado** (textos en borrador):

| Situación | Dice |
|-----------|------|
| Tiene puesto | "Vas 34.º en Mario Bravo" · "Estás a 2 de Aura del puesto de arriba." |
| Va primero | "Vas 1.º en Mario Bravo" · "Le llevás 6 de Aura a quien te sigue." |
| Sin Aura este mes | "Todavía no sumaste Aura este mes" · "Con tu próxima clase entrás al Olimpo." |
| Sede sin nadie | "Todavía no hay nadie este mes" · "Tu próxima clase te deja 1.º en Av. Diagonal." |
| Primera visita | se suma una frase: "Quiénes sumaron más Aura este mes. El Aura la sumás con cada clase y cada entrenamiento." |
| Oculto | no ve a nadie; cartel "El Olimpo de El Templo" con "Ir a mi Perfil" |

**Privacidad:**

- La portada muestra solo lo que el servidor ya le manda hoy a ese alumno. Ocultos y menores no aparecen porque el servidor no los manda.
- "A cuánto estás" es un número de Aura. **Nunca nombra a quien está arriba.**
- El alumno oculto no ve nombres ni puestos, igual que hoy.
- **Hallazgo:** en España los alumnos empiezan fuera del Olimpo y tienen que elegir aparecer. O sea que allá el estado "oculto" es el estado normal de la portada, no una rareza. Por eso está dibujado como una invitación y no como un error.

**Empates:** el frontón no inventa un orden. Si dos comparten el 1.º, hay dos pedestales de la misma altura con "1.º". Si 21 comparten el 3.º, el tercer lugar dice "21 alumnos" con tres caritas.

**Decisiones de la fase 221 que esto cambia** (las demás quedan como están):

| Decisión | Qué decía | Qué cambia y por qué |
|----------|-----------|----------------------|
| D-28 | Armado: encuentros arriba en fila deslizable, Olimpo debajo, pasados al final | La lista del Olimpo y sus controles pasan detrás de un toque. Es el pedido de Franco. En la dirección A se conserva el orden (encuentro arriba, Olimpo abajo). |
| D-15 | Fila propia fija, "sin la línea de cuánto te falta" | Suma "a cuánto estás del puesto de arriba". Sin esa línea, el adelanto de los tres primeros no le dice nada a quien va 34.º. Es un número, sin nombre. |
| D-17 | Cartel del oculto titulado "El Olimpo de la semana" (borrador) | Pasa a "El Olimpo de El Templo": la portada habla del mes. |
| D-25 | Pasados al final de Ágora | Pasan a la pantalla "Encuentros". Es la tarea menos frecuente. |
| D-20 | El aviso del lunes abre Ágora en la semana pasada | Abre directo la pantalla "Olimpo" en esa tabla. No pasa por la portada. |

Se conservan: empates y numeración (D-06, D-07, D-14), las tres tablas (D-09, D-10, D-29), las sedes (D-11, D-12), los períodos (D-16), la "i" (D-18), el punto de la barra que se apaga al entrar a Ágora (D-24), y la palabra "ranking" sigue sin aparecer.

## 4. Las tres direcciones

Las tres comparten lo de arriba. Cambia el material, el protagonista y lo que se siente al abrir.

### A · El frontón (recomendada)

Mármol claro. El templo de frente: frontón con "OLIMPO" grabado, un friso con "DICIEMBRE · MARIO BRAVO", dos columnas y, adentro, tres pedestales con los tres del mes. El escalón de la base es "tu lugar" y debajo va "Entrar al Olimpo". El encuentro va arriba, como una tablilla.

- **Protagonista:** el templo con los tres adentro. Es literalmente la idea de Franco.
- **A favor:** es la más de la marca; es clara como el resto de la app; se arma con CSS, sin ilustración nueva; los empates se leen solos por la altura de los pedestales.
- **En contra:** "tu lugar" es el más chico de las tres. La frase de primera visita queda justa en 360.

### B · La cumbre

Noche cálida a todo el ancho. El monte Olimpo, los tres parados en la cumbre y en dos salientes, y "Vos" marcado en la ladera con el camino punteado que falta. El encuentro va abajo, en una tarjeta blanca.

- **Protagonista:** la distancia entre vos y la cumbre.
- **A favor:** es la que más emociona y la que mejor cuenta "a cuánto estás".
- **En contra:** depende de una ilustración de verdad (la del sketch es un boceto); las posiciones son fijas y hay que ajustarlas ancho por ancho; es oscura, y la app de día es clara; cambia el orden de D-28.

### C · El marcador

Terracota, el mismo material de la tarjeta de planes de Oráculo. Tu Aura del mes en un número gigante dorado, debajo "Vas 34.º en Mario Bravo", y los tres primeros en un friso chico. El encuentro va abajo, en una tarjeta oscura.

- **Protagonista:** tu número.
- **A favor:** es la más barata; es la que mejor le habla a quien no está entre los tres; al alumno oculto igual le muestra su Aura ("Tu Aura sigue sumando").
- **En contra:** los tres primeros, que era el pedido, quedan en segundo plano; se parece demasiado a la primera tarjeta de Oráculo; en teléfonos altos queda una franja vacía en el medio; necesita un dato más de la API.

### Estados dibujados (en las tres, en 360, 390 y 412)

Fuera de los 10 primeros · Primera visita · Día 2 del mes · Sede con el Olimpo vacío · Va 1.º · Oculto del Olimpo · Sin encuentros · Encuentro "Nuevo" con el punto de la barra · Movimiento reducido.

## 5. Verificación

### Controles a la vista en la primera pantalla

Contados por la página (`medicion.json`: 4 pantallas × 9 estados × 3 anchos = 108 teléfonos).

| | Estado más común, 360 | Entre los 9 estados | Selectores | Objetivo (4, sin selectores) |
|---|---|---|---|---|
| **Hoy** | **10** | 3 a 11 | 8 | no cumple |
| **A · El frontón** | **4** | 2 a 4 | 0 | cumple |
| **B · La cumbre** | **4** | 2 a 4 | 0 | cumple |
| **C · El marcador** | **4** | 2 a 4 | 0 | cumple |

Los números de A, B y C son iguales en 360, 390 y 412.

### Qué se ve sin desplazar en 360

| | Encuentro | Los de arriba | Mi lugar | Queda debajo |
|---|---|---|---|---|
| **Hoy** | la tarjeta entera | 2 filas de 10 | no se ve | 793 px (754 en 390, 637 en 412) |
| **A, B y C** | entero, con "Asisto" | los tres | entero | 0 px: entra todo |

En los 81 teléfonos de A, B y C: 0 textos cortados, 0 piezas que se salen del ancho, 0 px debajo.

### Capturas miradas

Miré las 27 láminas de las direcciones (A, B y C × 3 anchos × 3 grupos de estados), `detalle-390`, la de "Hoy" en 360 y tres vistas de la página completa con el movimiento activo. Después del último ajuste en B (el marcador "Vos" sin Aura) volví a medir los 108 teléfonos y miré tres recortes, no las 9 láminas de nuevo. Lo que encontré mirando y corregí:

- títulos de encuentro cortados en 360 ("Asado de fin d…"): el bloque pasó a dos renglones;
- la frase de primera visita no entraba en A a 360: se acortó y los pedestales pasaron a ser flexibles;
- en B, los tres flotaban en el aire y el cartel "Vos" pisaba el botón: se redibujó el monte con salientes y se subió el marcador;
- **en B, con el movimiento activo, los tres quedaban corridos 52 px a la derecha.** Las capturas se sacan con el movimiento apagado y la medición no lo veía. Apareció recién al mirar la página como la va a abrir Franco. Corregido y vuelto a medir;
- en C, el título del friso se partía en dos renglones: se acortó.

### Prueba de 5 segundos (para hacer con 5 alumnos)

Es una prueba para saber qué se entiende de un vistazo, no qué gusta.

- **Qué se muestra:** la portada recomendada (A) en el estado "Fuera de los 10 primeros", en el teléfono del alumno, durante 5 segundos. Después se tapa. Sin explicar nada antes.
- **A quiénes:** 5 alumnos que no hayan visto Ágora. Al menos uno nuevo (menos de un mes) y uno de España.
- **Qué se pregunta, en este orden:**
  1. "¿Qué es esta pantalla?"
  2. "¿Qué harías primero?"
  3. "¿Te acordás en qué puesto estabas vos?"
- **Qué cuenta como acierto:**
  1. Nombra a los que van primeros, o el Olimpo, o el Aura del mes. No vale "novedades" ni "no sé".
  2. Dice "entrar al Olimpo", "ver la tabla" o "anotarme al asado". Falla si busca un filtro o dice "no sé qué tocar".
  3. Dice su puesto o que le faltaba poco. No hace falta el número exacto.
- **Cuándo pasa:** 4 de 5 aciertan la 1 y la 2, y 3 de 5 aciertan la 3. Si falla la 3, "tu lugar" es chico: agrandarlo o probar C.
- **Comparación:** repetir con la pantalla de hoy con otros 5. Mi apuesta es que en la de hoy la pregunta 2 se contesta con "no sé" o con un control del Olimpo.

## 6. Recomendación y mini spec

**Recomiendo A · El frontón**, tomando de C la idea para el alumno oculto ("Tu Aura sigue sumando") si se suma ese dato. Es la que responde más directo al pedido, la más de la marca, y la única que no necesita ni ilustración nueva ni cambiar el orden que Franco eligió en D-28.

Lo que sigue es el spec, sin tocar código. Los nombres son propuestas.

**Pantallas**

| Ruta | Qué es | De dónde sale |
|------|--------|---------------|
| `/agora` | La portada | `AgoraPage.vue` se reescribe |
| `/agora/olimpo` | El detalle del Olimpo | página nueva que aloja `OlimpoPanel` sin cambios |
| `/agora/encuentros` | Todos los encuentros y los pasados | página nueva con las tarjetas de `AgoraEncuentrosRail` en vertical y `AgoraPastEncuentros` |

**Piezas nuevas**

- `agora-cover.ts`: función pura que recibe la respuesta del Olimpo y devuelve qué dibujar (los tres lugares con sus empates, "tu lugar" y el estado). Con un test por cada uno de los 9 estados.
- `AgoraCoverOlimpo.vue`: el frontón. Solo dibuja lo que recibe. Es un único botón; el "Entrar al Olimpo" de adentro es un dibujo, como en Oráculo.
- `AgoraCoverEncuentro.vue`: la tablilla del encuentro con "Asisto".

**Qué pasa detrás de un toque**

- Tocar el frontón abre `/agora/olimpo` en la tabla del mes, mi sede, este mes. La pestaña elegida tiene que quedar a la vista (hoy "Aura del mes" queda fuera de la pantalla en 360).
- Tocar el encuentro abre ese encuentro, como hoy. "Ver los 2 encuentros" abre `/agora/encuentros`.
- Qué encuentro va en la portada: el primero que manda el servidor. Si hay uno "Nuevo", ese. (A confirmar.)

**Datos**

- `GET /api/members/aura/olimpo?tabla=mes&periodo=esta`, una vez al entrar. El store ya guarda cada combinación, así que el detalle abre sin esperar. Ojo: `OlimpoPanel` hoy vacía esa memoria al montarse (`resetOlimpo()`); hay que conservar lo que pidió la portada.
- Agregar `board.me.above` (ver sección 2). Es el único cambio de API, con tests de unidad y de integración.
- Primera visita: una marca guardada en el teléfono. No hace falta el servidor.

**Lo que no cambia**

- El punto del botón Ágora se sigue apagando al entrar a la portada, con las mismas condiciones de hoy.
- "Asisto" sigue teniendo una sola instancia de sus acciones y refresca solo esa tarjeta.
- El aviso del lunes sigue abriendo la semana pasada en todas las sedes, ahora en `/agora/olimpo`.

**Cuidados**

- Las alturas de los pedestales salen del CSS según el puesto. Nada de medir la pantalla con código: en iPhone eso puede colgar la app (trampa ya conocida).
- Todo el movimiento va detrás de "reducir movimiento".
- Para el lector de pantalla, el botón del frontón tiene que leer los tres nombres y el lugar del alumno en una frase.

## 7. Qué queda para Franco

1. Elegir dirección (o pedir otra ronda).
2. Una captura real de Ágora desde su teléfono, para comparar con la réplica.
3. Correr `consulta-forma-del-aura-del-mes.sql` (solo lectura) y ver si la distancia entre el 3.º y el 4.º es como la estimé.
4. Hacer la prueba de 5 segundos con 5 alumnos.
5. Confirmar los textos en borrador, sobre todo "Estás a 2 de Aura del puesto de arriba" y el título del cartel del oculto.
6. Decidir si en España, donde casi todos arrancan ocultos, la portada invita a participar (como está dibujada) o pone los encuentros primero.
7. El movimiento no se ve en las capturas: hay que abrir el HTML.
8. Si gana B, hace falta una ilustración de verdad del monte.

Detalle menor sin arreglar: en la réplica de "Hoy" un ícono se sale 1 px del ancho. Es solo de la réplica, no de las propuestas.
