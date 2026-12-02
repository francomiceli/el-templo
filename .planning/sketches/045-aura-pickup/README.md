---
sketch: 045
name: aura-pickup
question: "¿Cómo se ve el Aura del encuentro como un objeto de videojuego que flota sobre el botón y se 'agarra' al tocarlo? ¿Y qué palabra lleva el botón para que crezca el número de anotados?"
winner: null
tags: [app, aura, encuentros, mi-templo, agora, boton-asisto, animacion, microcopy, uat-comunidad-2]
---

# Sketch 045: El Aura como pick-up

Prueba en staging de Comunidad 2 (2026-12-02). Franco: "sobre el botón de asistir, que haya una especie de +x aura flotando para que llame más la atención" y "tipo cuando levantás un pick up en un videojuego, el +5 aura flotando". Parte de la variante A del sketch 044 (el "+N" de fondo, hoy en la app).

Dato que lo sostiene: el Aura del encuentro se acredita al tocar el botón (`el-templo-api/src/modules/encuentros/signup-service.ts:75`), así que "agarrar" el objeto es literal.

## How to View

Desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/045-aura-pickup/index.html`

Arriba: Aura (1, 2, 5, 0), palabra del botón, ancho (360/390/412), movimiento reducido. Tocá el botón para ver la animación de "lo agarraste"; "Volver a ver" la reinicia.

## Variants

- **A: El orbe** — esfera de luz dorada con el número, sombra en el botón y dos chispas que orbitan. Al tocar vuela al contador de Aura de arriba.
- **B: Texto de juego** — "+5 AURA" con contorno, como el número que salta en un RPG, con brasas que suben. Al tocar salta y se desvanece hacia arriba.
- **C: Haz de botín** — columna de luz desde el botón y una gema tallada girando con el número. Al tocar la luz se apaga y la gema vuela al contador.
- **D: La dracma** — moneda de templo que da una vuelta y destella cada tanto. Al tocar salta, gira y vuela al contador.
- **Pestaña "La palabra del botón"** — la misma tarjeta con Asisto, Voy, Me sumo, Quiero ir, Me anoto, Contá conmigo y ¡Vamos!, con la lectura de cada una. Recomendación de Claude: "Me sumo" (segunda: "Voy").

## What to Look For

- ¿Cuál llama a tocar sin volverse ruido en Mi Templo, donde hay más tarjetas?
- Con Aura 1, ¿el objeto promete de más?
- El costo: el pie de la tarjeta crece ~42 px cuando hay Aura.
- La animación de cobrar: ¿se entiende que el Aura "entró" en tu contador?
