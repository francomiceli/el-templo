---
sketch: 040
name: encuentros-admin
question: "¿Cómo crea gerencia un encuentro en el admin: formulario con vista previa (A), paso a paso (B) o calendario (C)?"
winner: "B+C"
tags: [admin, comunidad, encuentros, gerencia, fase-219]
---

# Sketch 040: Encuentros en el admin

Fase 219, pestaña nueva en Gerencia → Comunidad → Encuentros.

## Design Question

¿Cómo se crea un encuentro? Los campos son los mismos en las tres variantes (único o periódico, sede o lugar escrito, cupo opcional, sedes convocadas, quién puede anotarse, Reservable, Aura por anotarse, avisos). Cambia la forma de recorrerlos.

## How to View

Abrir `.planning/sketches/040-encuentros-admin/index.html` en el navegador.
Desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-comunidad-2/.planning/sketches/040-encuentros-admin/index.html`

Los botones "Cargar un ejemplo" llenan el formulario con la fiesta, la caminata con cupo, el periódico de la playa o un reservable. Todos los campos responden.

## Variants

- **A: Formulario con vista previa** — como crear una Novedad: un diálogo con todo a la vista, y al costado la tarjeta como la ve el alumno más una frase que resume lo que se publica. La pestaña es una lista de tarjetas con anotados, lista de espera y Aura. Es la más rápida de construir.
- **B: Paso a paso** — seis preguntas con opciones grandes. Arriba, la frase se arma mientras se responde y cada parte se puede tocar para corregirla. Más lento, difícil equivocarse.
- **C: Calendario** — la pestaña es un calendario de lunes a domingo. Se crea tocando un día; los periódicos se ven repartidos en las semanas antes de publicar. Tocar un encuentro existente muestra sus anotados y permite cancelar solo esa fecha.

## What to Look For

- Probar el periódico en las tres: ¿dónde queda más claro que son 13 fechas separadas?
- Probar Reservable: se apagan el lugar, el cupo y el Aura, porque los define Reservas. En domingo avisa que Reservas no abre.
- "Ver anotados" (tocar el número en una tarjeta de A o B, o un encuentro en C): gerencia ve a todos, ocultos incluidos, y la lista de espera.
- Si la frase resumen sirve como control antes de publicar.

## Elección (2026-11-27)

★ **Mezcla B + C**: el alta es el **paso a paso de B** y la pestaña Encuentros muestra el **calendario de C**.

- Tocar un día del calendario, o "Nuevo encuentro", abre el paso a paso con esa fecha ya puesta.
- Tocar un encuentro que ya existe abre el panel de C: anotados (ocultos incluidos), lista de espera y "cancelar solo esta fecha".
- Como en el 039 ganó A, el paso a paso suma una pregunta de portada (foto o dibujo de la casa).

## Lo que el sketch propone y hay que confirmar

- **"Cada mes"** repite el mismo día de la semana ("el primer sábado de cada mes"), no el mismo número de día.
- **Aura por anotarse:** de 0 a 5, arranca en 1.
- **Avisos:** un solo interruptor ("Avisar al publicar"); los demás salen solos y se listan para que gerencia los vea. En los periódicos, uno por serie. En los reservables no hay recordatorio propio (lo manda Reservas).
- **Reservable + periódico:** sin resolver (queda marcado en el CONTEXT como decisión abierta).
- **Portada:** no está en el formulario. Solo hace falta si en el 039 gana la variante A.
- Las sedes de ejemplo son inventadas, salvo Mario Bravo.
