---
sketch: 053
name: lista-por-accionables
question: "¿Cómo se ve la lista de una clase en el admin (SlotDetailDialog, 500 px) armada por grupos de accionables, con el texto de cada grupo (contexto + tres viñetas), quien está en dos grupos repetido, la asistencia y las etiquetas que quedan? A · La ficha (bloques con banda de color y el texto siempre a la vista), B · El renglón (título con su línea, las tres viñetas se abren con «Qué hacer») o C · El momento (una chuleta arriba ordenada por al llegar / durante / al terminar, y los grupos solo con su etiqueta)."
winner: "★ A · La ficha + botón «Ocultar viñetas» arriba que guarda la preferencia por profe (Franco, 2026-12-03)"
tags: [admin, horarios, slot-dialog, accionables, profes, fase-222]
---

# Sketch 053: la lista de la clase por accionables

Decisiones que lo arman: `/home/franco/projects/el-templo/.docs/DISCUSS-222-accionables-profe.md`, A-01 a A-26. Entre ellas: el orden prueba → celebrar → nuevo → vuelve → molestia → el resto (A-23), las etiquetas que quedan (A-24) y "Molestia o mal día" visible solo para profes y dueños.

Datos de ejemplo: martes 9, 19:00, Mario Bravo, con 10 anotados. Juan está en "Nuevo" y en "Molestia o mal día", y aparece en los dos. El botón "Recepción" muestra cómo queda la lista sin el grupo de molestia.

Abrir desde Windows: `file://wsl.localhost/Ubuntu/home/franco/projects/et-222-accionables/.planning/sketches/053-lista-por-accionables/index.html`

Captura: `capturas/las-tres-profe.png`

## Ronda 2 (2026-12-03)

Franco: "la A, y un botón arriba que diga ocultar viñetas que le guarde la preferencia al profe". El botón va en la línea de los contadores del encabezado. Al tocarlo quedan solo el título, el contador y la línea de contexto de cada grupo. Capturas: `capturas/A-ver.png` y `capturas/A-ocultas.png`.

Trampa del sketch: si el contenedor tiene `text-transform: uppercase`, los íconos de Material Icons se ven como texto, porque la ligadura distingue mayúsculas. Al ícono hay que ponerle `text-transform: none`.
