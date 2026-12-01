---
sketch: 042
name: oraculo-y-barra
question: "¿Cómo se ve la tarjeta de planes que se suma a la portada de Guía para formar Oráculo: fila liviana (A), puerta en terracota con el reloj de días (B) o tablilla de mármol con la línea del plan (C)? ¿Con qué íconos quedan Oráculo y Ágora en la barra, y la pantalla lleva título?"
winner: "D (B en terracota con la tarjeta premium Tu plan, sin título)"
tags: [app, oraculo, agora, barra-inferior, planes, guia, fase-220]
---

# Sketch 042: Oráculo y la barra de abajo

Fase 220 (milestone Comunidad 2). Decisiones en `.planning/phases/220-barra-de-abajo-oraculo/220-CONTEXT.md` (D-07 a D-20).

## Design Question

Oráculo es la portada de Guía de hoy más una tarjeta de planes. Las dos tarjetas que ya existen ("Empezá acá" y "Tus músculos") no se tocan, la de planes va siempre primera, muestra la situación del alumno en vivo y lleva a la pantalla de Planes de hoy. Lo que hay que elegir:

1. Cómo es la tarjeta de planes (forma, material y cuánto lugar le saca a las otras dos).
2. Si la pantalla lleva el título "Oráculo" o arranca directo con las tarjetas.
3. Qué par de íconos llevan Oráculo y Ágora en la barra.

## How to View

Abrir `.planning/sketches/042-oraculo-y-barra/index.html` en el navegador.
Desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/042-oraculo-y-barra/index.html`

Arriba se elige la variante (o las tres juntas) y:

- **Pantalla:** Oráculo, lo que pasa al tocar la tarjeta de planes, y Ágora provisoria.
- **Plan:** vigente, por vencer, vencido, sin plan.
- **Aviso:** ninguno, le cargaron un plan, alumno nuevo sin ver la guía. Prende el punto en el botón Oráculo y en la tarjeta que lo causó.
- **Título** e **Íconos:** los de cada variante, o forzar cualquiera para mezclar.

La tarjeta de planes y los botones Ágora y Oráculo de la barra funcionan.

## Variants

- **A: La fila** — tarjeta de planes baja y blanca, hermana de las filas claras de la app: ícono, "Tu plan", la situación en una línea y "Ver planes" como enlace. Sin título. Las dos tarjetas de hoy casi no pierden lugar. La más barata. Íconos: libro abierto y grupo de personas (los que ya aparecían de decorado en los sketches 039 y 041).
- **B: La puerta** — tarjeta de planes en terracota llena, del mismo peso que las otras dos, con un reloj que muestra los días que quedan y un botón crema. Con el plan vencido la tarjeta se oscurece. Título "Oráculo" arriba con una línea que explica qué hay. Íconos: llama y ronda de personas.
- **C: La tablilla** — tarjeta de planes en mármol grabado, con la línea del plan (desde, hoy, hasta) como la de la pantalla "Tu plan". Título en friso, centrado entre dos líneas. La más del mundo de El Templo. Íconos: brújula y globos de charla.

## What to Look For

- Cuánto pesa Planes frente a la guía: en A es una fila, en B y C es una tarjeta más.
- **Si la portada entra en una pantalla.** El marco es un iPhone de 390×844 con barra de estado y franja de abajo. Con la A entra todo, justo. Con la B y la C no entra: "Tus músculos" queda cortada (se ven el rótulo y el título) y hay que deslizar. En teléfonos más bajos se corta más. Hoy la portada de Guía entra entera.
- Si el título "Oráculo" ayuda a entender el nombre nuevo o sobra, ya que el botón de la barra lo dice.
- Íconos: la llama se puede leer como "racha" en una app de entrenamiento, y los globos de charla como "mensajes".
- Con el plan vencido, la B deja dos tarjetas oscuras seguidas (planes y "Empezá acá").
- La C repite adentro de Oráculo la misma línea de tiempo que el alumno ve al entrar a Planes.

## Lo que el sketch propone y hay que confirmar

- **Textos de la tarjeta:** "Tu plan" arriba; "3 veces por semana"; "Vence el 12 de diciembre" / "Vence en 3 días" / "Venció el 26 de noviembre" / "Todavía no tenés plan · Mirá los planes y elegí el tuyo"; con plan nuevo sin ver, "Te cargaron un plan nuevo".
- **Botón:** "Ver planes", y "Renovar" cuando el plan está por vencer o vencido. Los dos llevan a la misma pantalla de Planes.
- **Punto dentro de la tarjeta:** al lado del rótulo ("Tu plan ●", "Empezá acá ●"), no en una esquina.
- **Título:** "Oráculo" con la línea "Tu plan, la guía y tu cuerpo."
- **Ágora provisoria:** ícono, "Ágora", "La comunidad de El Templo. Acá vas a encontrar el Olimpo de la semana y los encuentros." y "Muy pronto". La reemplaza la fase 221 y nunca llega a las tiendas así.
- **Volver desde Planes:** una flecha "‹ Oráculo" arriba. El botón Oráculo de la barra sigue marcado.
- **Pases especiales** (los que tienen saldo de clases en vez de fecha): no están dibujados. En la B el reloj mostraría las clases que quedan.

## Elección de Franco (2026-11-30)

★ **D · Tu plan en terracota.** Franco: "del sketch 42 iría con la B, tal vez podés usar la tarjeta premium que ya está ahí para eso, sumarle el botón de ver planes, y usar el color este terracota para la card en este caso (por eso la elección B); y que no tenga título de oráculo".

Eligió la B por el color. La tarjeta es la premium "Tu plan" que ya existe en Planes (marco degradé, línea luminosa, línea de tiempo), en terracota y con el botón "Ver planes". Sin título. Se sumó al sketch como variante D, dibujada con los textos reales de la app. Íconos: libro abierto y grupo de personas (no los objetó).

**Ajuste del 2026-12-01.** Franco: "está bien la D pero el botón gigante de ver planes no, que sea del mismo tamaño que los otros". El botón "Ver planes" dejó de ocupar todo el ancho: mide lo mismo que "Ver la guía" y "Explorar" (46 de alto, ancho según el texto, a la izquierda). Con esto la D queda confirmada.

El control "Línea de tiempo" deja ver la alternativa de mostrar solo el plan actual, que es más baja. Se implementa la completa, igual que en Planes.

## Elección provisoria anterior (2026-11-30, reemplazada)

Franco pidió seguir con el plan y la ejecución sin frenar, así que Claude avanzó con una elección provisoria. **No es la elección de Franco: falta que la mire.**

- **Tarjeta de planes: B (La puerta).** Planes pasa de estar a un toque a estar a dos; la B es la que más compensa eso, y el reloj de días es información que la app ya tiene.
  Costo que apareció al hacer el UI-SPEC: con la B la portada deja de entrar en una pantalla y hay que deslizar para ver "Tus músculos" entera. Es lo primero que conviene mirar. Si eso no va, la A entra sin deslizar.
- **Título: con.** El nombre es nuevo y la línea de abajo dice qué hay.
- **Íconos: libro abierto y grupo de personas.** Son los que Franco ya vio en los sketches 039 y 041 sin objetarlos, y evitan la confusión de la llama con "racha".

La tarjeta de planes es un solo componente, el título es un bloque aparte y los íconos son dos nombres en una lista: cambiar cualquiera de las tres cosas después es un cambio chico.
