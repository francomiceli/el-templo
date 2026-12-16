---
sketch: 063
name: splash-primer-login
question: "¿Cómo se ve el splash del primer login que reemplaza al cuestionario: apertura de película, Reservá con la barra y la pantalla real, el QR con Mi Templo real, dos preguntas de ping pong, el objetivo y el +5 de Aura?"
winner: "única — aprobada en la ronda 3 (2026-12-15)"
tags: [app, onboarding, primer-mes, tu-camino, guia, ping-pong, aura]
---

# Sketch 063: Splash del primer login

## Design Question

Decisiones de Franco del 2026-12-15 (`.docs/primer-mes-2026-12-14/inventario-cuestionario-guia-2026-12-15.md` §5):

- El primer ping pong ES el splash del primer login y reemplaza al cuestionario.
- Se puede saltear. Si lo saltea, queda como paso I en «Tu camino empieza acá».

Pedido de Franco sobre el borrador de textos:

1. Texto centrado, como la introducción de una película.
2. Recorte de la barra de abajo donde está Reservas, más una captura de la pantalla de Reservas.
3. La pantalla «Te avisamos antes» no hace falta.
4. Lo mismo que en 2, con Mi Templo y Marcar asistencia.

El resto queda como estaba. Es una sola dirección, sin variantes.

## Ronda 2 (2026-12-15)

Pedido de Franco sobre la ronda 1:

- **La apertura está bien.**
  - Cada frase entra en dos tiempos: «Esto no es un gimnasio.» y, 1 s después, «Es una escuela de calistenia.». Lo mismo con «Sin máquinas. / Sin atajos.» y «Tu cuerpo / y un método.».
  - La fuente pasa a la de la marca: Geologica para las frases y Montserrat 800 para «TU CUERPO ES TU TEMPLO.».
- **Todo lo demás toma el diseño del onboarding de hoy:**
  - El fondo `bar-train2` en sepia con viñeta y desenfoque.
  - La tarjeta de vidrio con borde cobrizo.
  - La línea en Cormorant itálica arriba del título.
  - Las opciones oscuras con borde fino.
  - Los puntos de avance en terracota.
- **Los pasos van en orden:**
  - Primero «1 · Tocá Reservas, abajo» con el recorte de la barra.
  - Más abajo, «2 · Elegí el horario y reservá» con la captura de Reservas.
  - Lo mismo en el QR: 1 · Mi Templo en la barra, 2 · el botón Marcar asistencia.

## Ronda 3 (2026-12-15)

Lo que pidió Franco: «la apertura está bien, ahora está un poco lenta, acelerala un poco; para las pantallas 2 y 3, recortá un poco las screenshot grandes y centrá más todo con el lugar ganado».

- Apertura más rápida: segunda línea 0,7 s después de la primera, cada frase en pantalla unos 3 s. Total unos 15 s (antes 20).
- Capturas recortadas (`assets/reservas-corta.webp`, `assets/mi-templo-corta.webp`): en Reservas quedan los días, el turno de las 7 y el de las 17 con Reservar; en Mi Templo, «Tu clase de hoy» y el botón Marcar asistencia (se fueron «Tu 2026» y la novedad).
- Pantallas 2 y 3 centradas en vertical, con las capturas al 84 % del ancho.

## How to View

Abrir `index.html`. Los botones de arriba eligen la pantalla y el estado de la respuesta («Sin responder», «Bien» o «Mal»). «▶ Repetir apertura» vuelve a correr la intro, que dura unos 15 s.

Vista directa: `index.html#p=4&r=mal`. Las capturas están en `capturas/`.

## Pantallas

1. **Apertura.** Franjas negras de cine sobre la foto de la Guía, oscurecida, con un acercamiento lento.
   - Frases de a una que aparecen y se van: «Esto no es un gimnasio. Es una escuela de calistenia.» → «Sin máquinas. Sin atajos.» → «Tu cuerpo y un método.»
   - Cierra con «TU CUERPO ES TU TEMPLO».
2. **Reservá tu clase.** El panel de texto de la Guía.
   - Debajo, la captura real de Reservas con el botón Reservar marcado, y el recorte de la barra con Reservas marcada.
   - Los pasos van numerados: 1 · Tocá Reservas, 2 · Elegí horario y reservá.
3. **Al llegar, el QR.** Igual que la 2, con Mi Templo real y el botón Marcar asistencia marcado.
4. **Pregunta 1 de 2:** «¿Dónde reservás tu clase?». Si responde mal, ve tachada la que eligió y marcada la correcta, con una línea de por qué, y sigue igual.
5. **Pregunta 2 de 2:** «¿Qué hacés al llegar a la sede?».
6. **Objetivo:** «¿Qué te mueve a entrenar?», con Aprender calistenia, Ganar fuerza, Ganar resistencia y Bajar de peso.
7. **Cierre.** Moneda +5 ✦ Aura, «Tu primera recompensa», «Nos vemos en clase». Botones Reservá tu clase y Entrar a la app.

«Saltear» aparece en todas las pantallas menos en el cierre.

## Notas

- Las capturas de 2 y 3 son de la app real, local, con la cuenta de prueba de Franco.
  - En Mi Templo se ven su Aura y «Tu 2026».
  - El botón Marcar asistencia se forzó con una reserva de prueba a 5 minutos. En la app real aparece solo 20 minutos antes de la clase.
  - Para construirlo hay que capturar con un alumno nuevo.
- La barra recortada es la de Mi Templo, con Mi Templo activo. En la 2, el aro marca Reservas.
