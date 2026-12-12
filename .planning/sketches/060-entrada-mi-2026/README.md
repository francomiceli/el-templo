---
sketch: 060
name: entrada-mi-2026
question: "¿Qué dirección de arte tiene la entrada a «Mi 2026 en El Templo» en Mi Templo, ahora que va justo debajo de la card de hoy?"
winner: "B3 en terracota oscura, «Tu 2026» en blanco lleno, «en El Templo» debajo, solo la ficha de Aura"
tags: [app, mi-templo, mi-2026, resumen-del-ano, entrada, fase-225]
---

# Sketch 060: La entrada a «Mi 2026 en El Templo»

## Design Question

Franco, 2026-12-12 (probando el milestone en local): la entrada al resumen del año «tiene que estar mucho más arriba, justo abajo de la card premium», y pidió bocetos para rediseñarla. La entrada ya se movió (commit `9389630c7`). Hoy es un renglón crema con una estrella (`Mi2026Entry.vue`), pensado para ir al fondo de la pantalla.

¿Qué forma, material y letra tiene la entrada para que se note en ese lugar sin pelearse con la card oscura de hoy, que sigue siendo la acción principal?

Una ronda, tres direcciones de arte. Las tres muestran Mi Templo en un teléfono de 390 px con la barra, la card de hoy (copia del sketch 017) y la entrada.

## How to View

Abrir `.planning/sketches/060-entrada-mi-2026/index.html` en el navegador. No necesita conexión: las tipografías están en `assets/fonts/` y las imágenes salen de `el-templo-app/public/` con rutas relativas.

Botones de arriba:

- **Estado:** sin abrir · con 2 de 6 tarjetas compartidas · menos de 10 sesiones (la bienvenida).
- **Dirección:** las tres juntas o una sola.

Vista directa: `index.html#est=parcial&dir=B`.

Capturas en `capturas/`: `01-nuevo.png`, `02-parcial.png`, `03-bienvenida.png`.

## Variants

- **A · El relieve** (168 px). La crema del resumen con la piedra de las anillas a la derecha, la frase de la presentación («Este 2026 lograste más de lo que creés.») y un botón oscuro «Ver mi 2026». Es un pedazo de lo que hay adentro.
- **B · El mazo** (156 px). Bloque terracota con el templo de Sunión en dos tintas, «2026» en contorno y las seis tarjetas asomando en abanico con su dato (125, 18h, 3%, 400, 319, 45). Las ya compartidas se ponen doradas.
- **C · La inscripción** (92 px). Banda de mármol con el año tallado en números romanos (MMXXVI), una línea de texto y una flecha terracota. La más discreta y la más baja.

## Ronda 2 (2026-12-12): variantes de la B

Franco: «me gusta la B, tirame variantes de esa». Botón «Ronda: 2» (es la vista por defecto; `index.html#ronda=2&est=parcial`). Capturas `04` a `06-ronda2-*.png`. Las cuatro conservan la terracota, el templo en dos tintas y las tarjetas a la vista:

- **B1 · El abanico** (178 px). Las tarjetas son la protagonista, abiertas a todo el ancho como una mano de cartas. Arriba, «TU 2026 EN EL TEMPLO» y «Tu año, tarjeta por tarjeta».
- **B2 · El friso** (164 px). Seis metopas en fila sobre el escalón del templo, cada una con su dato y su nombre (SESIONES, MI HORA, MI SEDE, SQUATS, AURA, SEMANAS). La más ordenada y la que más informa.
- **B3 · La clara** (156 px). La B de la ronda 1 en terracota de día y tinta oscura: pesa menos debajo de la card de hoy.
- **B4 · El frontón** (184 px). Las tarjetas salen de adentro del templo, como de un sobre; el título va centrado en el frontón. La más «regalo».

En las cuatro, las tarjetas ya compartidas se ponen doradas y la bienvenida (menos de 10 sesiones) muestra una sola tarjeta con sus sesiones.

## Ronda 3 (2026-12-12): la B3 ajustada

Franco: «iría con la variante B3 con la letra contorneada como en la B original, y que diga Tu 2026 y abajo en El Templo». Botón «Ronda: 3» (vista por defecto; `index.html#ronda=3&est=parcial`). Capturas `07` a `09-ronda3-*.png`.

- **Ajuste final de Franco:** vio el contorno y pidió volver a la letra llena. Queda «Tu 2026» en tinta oscura llena.
- **Último ajuste de Franco:** «va mejor en fondo terracota y letras blancas, tiene más impacto». La ronda 3 muestra las dos juntas: la clara (anterior) y la terracota oscura con «Tu 2026» en blanco lleno. La elegida es la terracota.
- **CERRADO (Franco, 2026-12-12): «vamos con esta elección».** Sale «6 tarjetas» (y «2 de 6»): abajo a la izquierda queda solo la ficha de Aura («✦ +12», o «✦ 4 de 12» con tarjetas ya compartidas).
- Terracota clara y tinta oscura (B3), «Tu 2026» en letra llena, «en El Templo» debajo, las tarjetas en abanico a la derecha y la ficha de Aura abajo a la izquierda.
- **Regla de Franco del mismo día:** el mínimo de sesiones es información interna y nunca se le muestra al alumno. Salió «Todavía no llegás a las 10 sesiones» de las tres rondas y de la app (`fb80ae08c`); la bienvenida dice «Tu resumen se arma sesión a sesión».

## What to Look For

- ¿Se nota la entrada sin sacarle el lugar a la card de hoy?
- Cuánto baja lo que viene después (próximo encuentro, novedades): A y B ocupan casi lo mismo que una card entera; C, la mitad.
- La B adelanta los números del resumen antes de abrirlo. ¿Suma o le quita sorpresa?
- El estado «2 de 6 compartidas»: ¿hace falta mostrar el avance del Aura en la entrada?
- La bienvenida (menos de 10 sesiones): ¿merece el mismo lugar arriba, o esa va más chica o más abajo?

## Abierto (no lo resuelve el sketch)

- Hasta cuándo queda arriba. Hoy se muestra siempre que el alumno sea elegible.
- La entrada carga sola después que el resto: arriba empuja todo hacia abajo al aparecer. Al construir la elegida hay que reservarle el lugar como a las otras tarjetas (fase 203).
