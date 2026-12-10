---
sketch: 057
name: mi-ano-en-el-templo
question: "¿Qué dirección de arte tienen las tarjetas de «Mi año en El Templo», vistas dentro de una historia de Instagram, y cómo se ve la suma de Aura en la pantalla desde donde se comparten?"
winner: "C"
tags: [app, compartir, resumen-del-ano, historia, instagram, aura, fase-225]
---

# Sketch 057: Mi año en El Templo

## Design Question

¿Qué dirección de arte tienen las tarjetas del resumen del año (fase 225, D-16)? Se ven dentro del marco real de una historia de Instagram, como conjunto completo y en la pantalla de la app desde donde se comparten, con la señal del Aura.

## How to View

Abrir `.planning/sketches/057-mi-ano-en-el-templo/index.html` en el navegador. Los botones de arriba cambian las tres direcciones a la vez. Tres vistas: «Historia de Instagram» (una tarjeta a tamaño real), «Las tarjetas juntas» (el conjunto de cada dirección) y «En la app (con el Aura)».

## Variants

- **A · Sobre la foto** — la hermana de «Mi semana» (sketch 055 B): la foto manda y los números van sueltos encima, en blanco. Sin foto, cada tarjeta lleva un templo distinto en terracota; la del Aura va en dorado oscuro. Es la que menos trabajo pide: usa el mismo armado que ya existe.
- **B · La vasija** — cerámica griega: dos tintas planas, guarda de grecas arriba y abajo y el número dentro de un disco. Cada tarjeta invierte los colores (arcilla, negro, crema) y la del Aura es una moneda de oro. Con foto, la foto entra al disco en dos tintas y el número pasa a una cartela.
- **C · La inscripción** — mármol tallado: el relieve real de la app arriba (`bars-open.webp`), el número grabado y pintado en terracota, los datos en columnas y la invitación en el zócalo. Con foto, la foto ocupa el lugar del relieve, en tono piedra.

## What to Look For

- En «Las tarjetas juntas»: si las cinco se reconocen como una serie y a la vez se distinguen entre sí. En A y B cada tarjeta cambia de fondo; en C son casi iguales.
- Cuál se reconoce como El Templo sin leer nada, en medio de otras historias (A y B oscuras o de color, C clara).
- Si el número principal se lee de un vistazo y los datos chicos no se pierden (la tarjeta 4 y la general llevan cuatro).
- Cómo queda cada una con foto propia y sin foto.
- La tarjeta de bienvenida, para quien no llega a 10 sesiones.
- En «En la app»: si la suma de Aura se entiende sin leer el texto de abajo.

## La señal del Aura (igual en las tres)

Va en la pantalla de la app, no en la imagen que se publica. Tres avisos a la vez, sobre la pantalla oscura del sketch 056 A:

- Una fila de fichas doradas debajo de la tarjeta, una por tarjeta: dice «+2» mientras no se compartió y pasa a un tilde cuando sí. Sirve también para saber en qué tarjeta estás.
- La ficha «+2 ✦» apoyada sobre el botón «Compartir». Al compartir, el botón se vuelve dorado y dice «Sumaste ✦2».
- El contador arriba a la derecha («✦ 4 / 10») y una línea al pie que lo explica con palabras.

Estados para probar con «Ya compartidas»: ninguna, dos, recién compartí esta, todas.

## Notas

- **Títulos (propuestas de Claude, a elegir):** Juego 1: Mi entrenamiento (Franco cambió «Mi constancia» el 2026-12-10) · Mi momento · Mi camino · Más que entrenar · Mi año en El Templo. Juego 2: Mis sesiones · Mi hora · Mi camino · Mi Aura · Mi año en El Templo. Van en primera persona porque la tarjeta la publica el alumno, como «Mi semana de entrenamiento». «Mi camino» sale de «Comenzá tu camino» y «sesiones» de la regla de marca; el resto no sale de ninguna fuente de la marca.
- **Textos de los datos en primera persona** («mi hora de entrenar», «sesiones en mi semana más fuerte», «de Aura que di»): decisión de Claude, sin revisar por Franco.
- **Agregados de Claude que no están en el CONTEXT:** «cuando empecé» (mes y año de ingreso) en la tarjeta 3, para que no quede con un solo dato en los alumnos de una sola sede (3 de cada 4); y el «2026» chico en la tarjeta general. Franco decidió que los números van sin aclaración de período (D-11): si el «2026» molesta, se saca.
- **Alumnos de ejemplo:** armados con los percentiles medidos en producción (36 sesiones el del medio, 91 el antiguo). El «justo en el piso» (12 sesiones) muestra la regla D-02: no le aparecen la tarjeta 2 ni la 4 porque no tiene datos para llenarlas. Los cortes exactos se definen al planificar.
- **La tarjeta de bienvenida** no suma Aura en el boceto: su botón es «Invitar a entrenar» (la invitación simple no suma, supuesto de la 223).
- La línea de la invitación es la de Franco de la 223, con el código nuevo de la 224 (`FRAN-7K2Q`).
- Fotos: las de la web de El Templo, como ejemplo de foto del alumno. Sedes nombradas por calle.
- Fuera del boceto: el aviso a pantalla completa del estreno (usa el de la 223) y dónde queda el resumen después.
- El logo va incrustado en el archivo como máscara para poder teñirlo; las tipografías vienen de Google Fonts, hace falta conexión.

## Ronda 2 (2026-12-10): rediseño a partir de un brief externo

Franco trajo un brief de rediseño escrito por otro agente sobre la captura de la ronda 1. Se ve con el botón «Ronda: 2». Pide un sistema de tres piezas de la misma familia, probado con tres juegos de datos (9 · 6 · 3, 36 · 23 · 4, 184 · 48 · 6):

- **1 · Principal: crema corregida** — parte de la C. Número y títulos en Montserrat pesada, «sesiones» debajo del número, logo completo, todo alineado a la izquierda y el código en una franja propia como segundo nivel de lectura.
- **2 · Alternativa oscura** — el mismo armado con fondo oscuro, número en crema y la franja del código en crema.
- **3 · Tarjeta de logro: el medallón** — el disco de la B sin negro ni grecas, para un récord («Mi semana más fuerte»), con el mismo logo, título y franja.

Vistas: «Historia de Instagram» (con el botón de zonas seguras: 250 px arriba y 340 px abajo sobre 1920) y «Las 9 piezas».

Lo que no cerró del brief:

- **El navy no es de El Templo.** La paleta de la app y de las TV es cálida y sin azul (`el-templo-app/src/css/quasar.variables.scss`: "no blue anywhere", "charcoal-based, NOT navy-based"). Franco, 2026-12-10: quien armó el brief no tuvo en cuenta esos colores. La serie va en carbón cálido, crema y terracota. El botón «Paleta» deja el navy solo para comparar.
- **El caso de 9 sesiones** no recibe resumen (piso de 10, D-13). En el caso bajo la protagonista es la frase «Mi camino recién empieza» y los tres datos van chicos e iguales.
- **La racha** está descartada (D-09): el medallón queda para la semana más fuerte.
- **Tipografía:** Montserrat para número, títulos y código, Geologica para los datos; las dos ya están en la app. Una serif con peso obligaría a sumar una tipografía.
- **Título:** el brief dice «Mi constancia»; va «Mi entrenamiento» por pedido de Franco.
- El brief solo cubre la tarjeta 1. Si gana este sistema, falta llevarlo a las otras cuatro y a la foto propia del alumno (que en la 223 es opcional).

## Ronda 3 (2026-12-10): las ideas del brief sobre las tres direcciones

Pedido de Franco: probar las ideas del brief en las tres direcciones originales. Se ve con «Ronda: 3» (es la que abre por defecto). Las tres comparten el esqueleto: logo completo, título y número en Montserrat pesada, «sesiones» debajo del número, datos con etiquetas más grandes, el código en su propia franja y los márgenes de Instagram de 250 y 340 px.

- **A · Sobre la foto** — el templo en terracota de fondo, datos en crema, franja del código en crema.
- **B · La vasija** — terracota plana, el número en un medallón crema, sin negro y con una sola greca apagada sobre la franja.
- **C · La inscripción** — es la 1 de la ronda 2 (crema con el relieve de las anillas y franja oscura).

Lo que cambia entre las tres ya es solo el fondo y dónde vive el número (suelto o en medallón).

Dichos de Franco (2026-12-10):

- De la ronda 2 le gusta la 1 (crema corregida). Ajustes pedidos y aplicados: más aire entre los datos y la franja oscura; con el código oculto dice «ESCRIBÍ A» (no «escribile»), el arroba más chico y «1 sesión gratis de prueba», porque sin código no es una invitación.
- Esta ronda es solo para el resumen del año: la foto propia del alumno acá no importa tanto.
- Para «Mi semana» (fase 227): si el alumno quiere compartir sin foto propia, ofrecerle algunos fondos por defecto de El Templo, por ejemplo los de la ronda 1 adaptados.

## Ronda 4 (2026-12-10): la C completa

Franco pidió opinión; Claude recomendó la C (la crema). Franco agregó que no se espera que nadie comparta más de una tarjeta, así que no hace falta que se distingan entre sí: van todas en la crema, sin alternar con la oscura y sin medallón. Se ve con «Ronda: 4» (abre por defecto):

- «Una tarjeta, tres alumnos»: la tarjeta elegida con los datos del alumno del medio, del antiguo y del que está justo en el piso.
- «Las tarjetas de un alumno»: las cinco y la de bienvenida.

Comprobado en captura: entran la hora de cinco caracteres (19:00), el Aura de tres cifras con su estrella, la tarjeta 4 con cuatro datos y la general con tres o cuatro. Al alumno justo en el piso no le aparecen la 2 ni la 4.

### Cambios de Franco sobre la ronda 4 (2026-12-10)

- El nombre pasa a «Mi 2026 en El Templo» (sobretítulo de cada tarjeta y título de la general).
- En la tarjeta del tiempo, MESES o AÑOS va al tamaño del número: «7 MESES», «3 AÑOS», con «en El Templo» debajo.
- Vista nueva «En la app: presentación, tarjetas y cierre»: el resumen abre con una pantalla de presentación y termina con una de cierre que mira al 2027. Textos propuestos por Claude, sin confirmar:
  - Presentación: sobretítulo «TU 2026 EN EL TEMPLO» (Franco) / «Este 2026 lograste más de lo que creés.» (Claude, sin confirmar) / «Clase a clase fuiste armando tu camino en El Templo. Te presentamos este resumen para que compartas tus logros.» (Franco) / botón «Ver mi 2026».
  - Cierre: «Que el 2027 nos encuentre entrenando.» / «Por más entrenamientos, más aventuras y más encuentros al aire libre. Gracias por ser parte de esta comunidad.» (la primera frase es de Franco) / botón «Compartir mi 2026» y «Volver a Mi Templo».

## Cierre del sketch (2026-12-10)

**Dirección que queda: la C de la ronda 4** (crema con el relieve de las anillas, número y títulos en Montserrat pesada, código en franja oscura propia), igual para las cinco tarjetas y la de bienvenida. Franco trabajó sobre ella y dio por buenos los textos de presentación y cierre ("está bien así"): sobretítulo «TU 2026 EN EL TEMPLO», título «Este 2026 lograste más de lo que creés.» y «Clase a clase…» tal cual.

Títulos de las tarjetas: juego 1 (Mi entrenamiento · Mi momento · Mi camino · Más que entrenar · Mi 2026 en El Templo). Franco corrigió solo el primero; los otros no los objetó.

Sin ver en un teléfono. Pendiente al construir: dar contraste a la barrita de avance sobre el relieve claro.
