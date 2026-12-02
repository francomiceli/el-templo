# UAT Comunidad 2 en staging — hallazgos y veredictos

Prueba guiada iniciada el 2026-12-02 con la cuenta de Franco (`francomiceli.94@gmail.com`, usuario 5230 de `eltemplo_staging`, Flex+ asignado desde el admin), en el navegador del teléfono contra `app-staging.eltemplo.org`. Guía: `GUIA-UAT-COMUNIDAD-2.md`.

## Veredictos

| Paso | Origen | Resultado |
|---|---|---|
| Pop-up a un alumno sin plan | 219.1 D-12/D-20 | OK por diseño: lo ve todo alumno mayor de 18 que no respondió la versión vigente, tenga plan o no |
| E5.1/E5.2 pop-up y "Acepto" | 219.1 §1.1, §1.2 | OK |
| E6.1 tres interruptores | 218 §1.1–1.4 | OK de comportamiento; cambio de nombre (H1) |
| E1.2 domingo y varias fechas | 219 (b), (c) | OK por código, a pedido de Franco (domingo elegible con test, tope de 6 en el alta y en el servidor, sin "cada semana") |
| E1.1 alta de encuentro paso a paso | 219 (a), 221 §6.1, §6.3 | OK (7 pasos, frase arriba, "todas las sedes de Argentina" sin selector, barra en el calendario) |

## Hallazgos

| # | Qué | Decisión | Estado |
|---|---|---|---|
| H1 | El interruptor "Aparecer en quiénes van" | Se llama "Aparecer en Reservas y encuentros" (controla la lista de clases, la de encuentros y quién te puede regalar Aura). "Aparecer en el Olimpo" queda igual: llamarlo "Ágora" engañaría, porque los encuentros dependen del otro | Hecho, sin push |
| H2 | El ícono de Ágora en la barra se ve más chico que el resto (el glifo `groups` es ancho y bajo) | Pasa de 24 a 28 px | Hecho, sin push |
| H3 | "Sé el primero" en encuentros desalienta (tarjeta, página del encuentro y vista previa del admin) | Con 0 anotados el contador no muestra nada y la caja "Quiénes van" de la página no aparece. "Sé el primero" de las clases en Reservas queda igual (no es de este milestone) | Hecho, sin push |
| H4 | La vista previa del admin no mostraba el "+N" de Aura de fondo junto al botón (sí estaba en la app) | Copia del de la app (220.1 D-09), con la misma regla: modo Asisto y Aura mayor a 0 | Hecho, sin push |
| H5 | El botón con el Aura: Franco quiere el "+N" como pick-up de videojuego, pero EMBEBIDO en el botón, no flotando encima. Y revisar la palabra ("Asisto") | Sketches 045 y 046 (objetos que flotan encima, descartados como forma, sirven de ingredientes); derivado a otro agente: sketch 047 "Aura en el botón" | En curso (otro agente) |
| H6 | Ágora en el teléfono: demasiados botones y pills, le falta diseño. Pide una portada que invite a entrar, como la de Oráculo, con un adelanto (p. ej. el top 3 del Aura del mes) | Derivado a otro agente: sketch 048 "Portada de Ágora" | En curso (otro agente) |
| H7 | Olimpo: siendo primero (y solo), Franco se veía dos veces: en la lista y en la fila propia fija de abajo | La fila propia de abajo aparece solo si quien mira NO está ya en la lista (`showOwnRow`); si está, su fila de la lista va resaltada. Ajusta la lectura de D-15 ("siempre") | Hecho, sin push |
| H8 | Página del encuentro: la caja "Quiénes van" era demasiado grande | Pasa a ser una fila más, igual que "Cuándo" y "Dónde": ícono, "132 van", barra de cupo si hay, y caras de 28 px con los nombres y una flecha que abre la lista completa | Hecho, sin push |
| H9 | Franco: poder elegir al crear/editar un encuentro si se muestra cuántos van ("132 van" o solo "van" junto a las caras) | Solo sin cupo; nombres "Vos, Martina y otros"; migración 0371 `show_going_count` (commits 4c3f4b0a6, 4366d9852, d3066ae5c) | Hecho, sin push |
| H10 | Franco: poder cargar un enlace (por ejemplo, entradas de Venti) | Botón en la página del encuentro con texto elegible ("Comprar entradas" por defecto), solo https; columnas `link_url` y `link_label` en la 0371 | Hecho, sin push |
| H11 | Tarjeta del encuentro: "En 9 días" arriba a la derecha necesita una flecha que indique que se abre | Chevron junto a "En N días" en EncuentroCard (encargado al ejecutor de la portada 048, que tiene ese archivo) | En curso |
| H12 | Admin: poder elegir que haya o no un botón de acción (comprar entradas) y ver cómo se ve | Interruptor "Agregar un botón con un enlace" en el paso "Qué"; al prenderlo, enlace, texto y la vista previa del botón como lo ve el alumno. Apagarlo borra lo cargado | Hecho, sin push |
| H13 | Página del encuentro: "1 va" se ve raro y las caras quedaban debajo | Con la lista a la vista, caras y nombres en UNA línea ("Vos", "Vos y Martina", "Vos, Martina y 130 más"); el número suelto solo para quien no ve la lista; con cupo, "12 de 20 lugares" bajo la barra | Hecho, sin push |
| H14 | Sacar "+5 de Aura por anotarte" y "Sumaste 5 de Aura por anotarte" de la página del encuentro | Fuera la píldora (`auraPill`, `auraPillBefore`, `auraPillAfter` y sus tests); la ficha del botón ya lo dice | Hecho, sin push |
| H15 | Sacar "Sumás ✦ N de Aura al anotarte" de la barra de abajo de la página del encuentro | Fuera la nota (`auraNoteLabel` y sus estilos); la ficha del botón ya lo dice | Hecho, sin push |
| D-1 | Límite de 2 regalos de Aura por semana a la misma persona (220.1, plan 07 opcional) | Franco 2026-12-02: queda como está. El plan 07 no se ejecuta | Cerrado |
| H16 | Portada de Ágora: "Primeros en Moreno" no se entiende (¿del mes? ¿de la semana?) y "En 9 días" en la tarjeta del próximo encuentro sobra | "Este mes en Moreno"; sin "En N días" en la tarjeta (Mi Templo y Ágora), queda la flecha. El fondo del Olimpo con foto real: sketch 049, Franco genera una imagen nueva | Hecho, sin push (fondo: foto de Sunión de Franco, `public/agora-olimpo.webp`, sepia + velo terracota) |
| H17 | Portada de Ágora en staging: un espacio vacío muy grande (`agora-cover__grow`) | La tarjeta del Olimpo se estiraba para llenar la pantalla y los espaciadores tomaban el sobrante: ahora mide lo que su contenido y el aire entre bloques es fijo (14 px) | Hecho, sin push |
| H18 | Regalar Aura con dos clases pendientes: la hoja abría siempre la que vence antes (la de ayer) y había que regalar ahí para llegar a la de hoy | La hoja recibe todas las pendientes, abre en la MÁS RECIENTE y muestra un selector ("Hoy 19:00" / "Ayer 8:00 · vence hoy") cuando hay más de una. Sin cambios en la API | Hecho, sin push (entra en 1.9.10) |
