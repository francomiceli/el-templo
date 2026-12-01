---
sketch: 043
name: agora-olimpo-y-encuentros
question: "¿Cómo se arma Ágora con el Olimpo (dos tablas, por sede y general, dos semanas) y los encuentros: Olimpo arriba en una escalinata de mármol (A), dos pestañas con lista clara (B) o encuentros primero y una estela oscura por tabla (C)?"
winner: "D (el armado de la C con el Olimpo como se ve en la B)"
tags: [app, agora, olimpo, encuentros, comunidad, fase-221]
---

# Sketch 043: Ágora, el Olimpo y los encuentros

Fase 221 (milestone Comunidad 2). Decisiones en `.planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/221-CONTEXT.md` (D-01 a D-27; D-26 pide este sketch).

## Design Question

Ágora tiene que mostrar el Olimpo y los encuentros. Lo que hay que elegir:

1. Qué va primero y cómo conviven (una pantalla, pestañas, filas que se deslizan).
2. Cómo se pasa de una tabla a otra, pensando en que va a haber más tablas (D-10).
3. El material del Olimpo y cómo se ven los empates.

## How to View

Abrir `.planning/sketches/043-agora-olimpo-y-encuentros/index.html` en el navegador.
Desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/043-agora-olimpo-y-encuentros/index.html`

Dentro del teléfono funcionan: cambiar de tabla, de sede, de semana, abrir la regla (la **i**), las pestañas de la B y "Ver los 10 puestos" de la C. Arriba:

- **Quién mira:** no está entre los 10, está entre los 10, tiene plan de todas las sedes (aparecen todas las sedes para elegir), no participa de la comunidad (ve el cartel).
- **Momento:** mitad de semana o lunes temprano (la tabla vacía).
- **Encuentros:** tres próximos o ninguno.
- **Punto de aviso:** el punto en el botón Ágora y la etiqueta "Nuevo".
- **Nombres de las tablas:** llanos ("Aura de la semana", "Aura recibida") o del Templo ("Hazañas", "Ofrendas").
- **Regla:** el tooltip abierto o cerrado.

## Variants

- **A: La escalinata** — el Olimpo arriba y los encuentros debajo, en una sola pantalla. Mármol claro con frontón. Cada puesto es un escalón y los empatados comparten el escalón, con sus caras juntas. Las tablas son dos botones grandes; la semana, dos palabras arriba. Tu fila es una barra terracota al pie de la escalinata.
- **B: Las tablillas** — dos pestañas arriba, Olimpo y Encuentros. Lista clara con una fila por alumno; los empatados repiten el número en gris. La semana se cambia con flechas y muestra las fechas. Tu fila queda fija sobre la barra de abajo. La más simple de construir y la que más se parece al resto de la app.
- **C: Las estelas** — los encuentros primero, en una fila que se desliza. Debajo, cada tabla del Olimpo es una estela oscura con frontón y el Aura en dorado; se pasa de una a otra deslizando. Muestra cinco puestos y "Ver los 10 puestos". Sumar una tabla es sumar una estela.

## Elección de Franco (2026-12-01)

★ **D · Encuentros primero, Olimpo en lista.** Franco: "la opción C, pero la parte de olimpo que se vea como se ve en la opción B".

Queda el armado de la C: los encuentros arriba, en una fila que se desliza, el Olimpo debajo y al final los encuentros que ya pasaron. El Olimpo se ve como en la B: la semana con flechas y fechas, las dos tablas en un control de dos botones, las sedes en una fila, la regla en la **i** y una lista clara con una fila por alumno, donde los empatados repiten el número en gris. No hay estelas oscuras ni tablas que se deslizan. Tu fila queda como última fila de la lista, resaltada (en la B estaba fija sobre la barra de abajo; acá el Olimpo no ocupa toda la pantalla). Se sumó al sketch como variante D y es la que abre por defecto.

Decidido después (2026-12-01): las tablas se llaman "Aura de la semana" y "Aura recibida". Sobre el hallazgo de la numeración (abajo), Franco: "en el caso de los 17 terceros mostrar los que entren hasta que sean 10 en total, no pasa nada". La tabla muestra 10 alumnos en total y la numeración sigue saltando. El sketch todavía dibuja la regla anterior (todos los empatados del corte, resumidos): el UI-SPEC manda.

## What to Look For

- Qué querés que se vea primero al entrar: el Olimpo (A), lo que el alumno eligió la última vez (B) o los encuentros (C).
- Cómo se leen los empates: un escalón compartido (A y C) o filas con el número repetido (B).
- Con plan de todas las sedes aparecen siete botones de sede: en las tres se deslizan en una fila.
- La C tapa parte de la segunda estela: se entiende que hay otra tabla, pero no se ven las dos a la vez.
- En la A, para llegar a los encuentros hay que pasar toda la escalinata.

## Lo que el sketch dejó a la vista

- **Los empates y la numeración que salta se comen la tabla de "Aura recibida".** Como los regalos valen 2 y hay pocos por semana, muchos alumnos terminan con 2, 4 o 6. Si 7 comparten el 2.º puesto, el siguiente es 9.º, y si 18 comparten el 9.º, la tabla termina ahí: "los 10 primeros puestos" pueden ser solo 3 o 4 escalones con mucha gente. En la general pasa más que en una sede. Con "Aura de la semana" casi no pasa. Es consecuencia de D-07 (numeración como en el deporte) más D-14 (10 primeros puestos); con la numeración corrida (1.º, 2.º, 3.º por escalón) no pasaría.
- Con grupos grandes hay que resumir: la A y la C muestran tres caras y "18 comparten el puesto"; la B muestra tres filas y "y 15 más con 6 de Aura".
- Dos botones de sede y el selector de semana no entran en una misma fila a 390 px: la semana tiene que ir en otro renglón.

## Lo que el sketch propone y hay que confirmar

- **Nombres de las tablas:** "Aura de la semana" y "Aura recibida", o "Hazañas" y "Ofrendas".
- **Regla (tooltip):** "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Si dos tienen la misma Aura, comparten el puesto. Se reinicia cada lunes."
- **Cartel de quien no participa:** "El Olimpo de El Templo. Para verlo y ser parte, sumate a la comunidad de El Templo desde tu Perfil." y el botón "Ir a mi Perfil".
- **Tu fila:** "14.º · Vos · con 1 más · 15 ✦". Sin Aura todavía: "Vos · sin Aura todavía".
- **Lunes temprano:** "La semana recién empieza. Sumá Aura y subí al Olimpo."
- **La general se llama "Todas las sedes"** (son las del país del alumno).
- **Encuentros:** la primera línea de la tarjeta dice cuánto falta ("En 7 días"), con "+1 ✦" si da Aura y "Nuevo" si no lo viste. Los que ya pasaron son filas bajas con "18 anotados" o "16 fueron" según se haya tomado asistencia.
- **Sin encuentros:** "No hay encuentros próximos. Cuando se publique uno lo vas a ver acá."

Nombres, caras, lugares y números son inventados. Las sedes son las reales, por su calle.
