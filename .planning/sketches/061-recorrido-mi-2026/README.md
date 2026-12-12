---
sketch: 061
name: recorrido-mi-2026
question: "¿Cómo se recorren las tarjetas de «Mi 2026» para que primero se vean bien, pensadas para el alumno, y qué pasa con la tarjeta al tocar «Compartir»?"
winner: null
tags: [app, mi-2026, resumen-del-ano, recorrido, compartir, fase-225]
---

# Sketch 061: El recorrido de «Mi 2026»

## Design Question

Franco, 2026-12-12 (probando en local): al pasar de una tarjeta a otra en `/mi-2026` se ve todo dentro del recuadro de vista previa de compartir (tarjeta chica sobre fondo oscuro, monedas +2, «Con mi código»). No tiene que pasar: primero las tarjetas se ven bien, grandes, pensadas para el alumno; recién al tocar «Compartir» se abre directo el menú del teléfono. Duda de Franco: si la tarjeta se aleja o se achica en ese mismo movimiento.

Una ronda, tres direcciones. Cada una responde la duda de una manera distinta.

## How to View

Abrir `.planning/sketches/061-recorrido-mi-2026/index.html`. Botón «Momento»: viendo la tarjeta · al tocar «Compartir». Vista directa: `index.html#mom=compartir`. Capturas en `capturas/`.

## Variants

- **A · A sangre.** La tarjeta es la pantalla entera, como una historia: el relieve arriba hasta los bordes, el número enorme, barritas de avance arriba, se pasa tocando los costados o deslizando. Abajo, «Compartir ✦ +2». **Al compartir no se mueve nada:** el menú del teléfono sube encima. La franja del código no se ve mientras mirás (va en la imagen que se manda); un renglón chico dice «Va con tu código · Sin código».
- **B · La mesa.** La tarjeta es un objeto sobre un fondo terracota, casi a todo el ancho, con las vecinas asomando a los costados; se pasa deslizando. Es exactamente la imagen que se manda (con la franja del código). **Al compartir se achica, se inclina y se aleja hacia arriba** mientras sube el menú: «esto es lo que mandás».
- **C · El rollo.** No hay tarjetas mientras mirás: todo el año es una página con la letra de la app que se baja con el dedo, cada dato con su botón «Compartir ✦ +2» (o «Compartida ✦»). **La tarjeta aparece recién al compartir,** como una miniatura que salta al lado del dato.

## What to Look For

- ¿Se siente «para mí» antes que «para publicar»? A y C son las que más se alejan de la vista previa de hoy.
- La duda del movimiento: A no mueve nada, B achica y aleja, C hace aparecer la tarjeta.
- Dónde queda «Con mi código»: en A y B es un renglón chico bajo el botón; en C no está dibujado.
- La presentación («Este 2026 lograste más de lo que creés») y el cierre («Que el 2027 nos encuentre entrenando») siguen en A y B como primera y última pantalla; en C serían el encabezado y el final de la página.

## Notas para construir

- Compartir solo cuenta si el menú termina en compartido (`share-flow.ts`, commit `a7a1fcfdf`): por eso el ✦ +2 nunca se festeja al tocar el botón, recién a la vuelta del menú.
- Hoy la tarjeta que se ve es la imagen compuesta (JPEG 1080x1920). En A y C lo que se ve pasa a ser HTML de la app y la imagen se compone solo para mandarla; en B se puede seguir usando la imagen.
