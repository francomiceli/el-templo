-- Encuentros: el boton del enlace puede ocupar el lugar de "Voy" (pedido de Franco, 2026-12-04).
--
-- Una columna nueva en encuentros, por fecha, igual que link_url, link_label y link_premium:
--   link_replaces_going  TINYINT(1) NOT NULL DEFAULT 0
--       0 = "Voy" y el boton del enlace son dos cosas distintas (como hasta ahora)
--       1 = el boton del enlace va en el lugar de "Voy" con la ficha de Aura.
--           Al tocarlo el alumno abre el enlace y queda anotado, igual que con "Voy".
--       Sin enlace y texto cargados no cambia nada.
--
-- Los encuentros que ya existian quedan en 0.
-- Solo agrega una columna, no borra ni renombra nada.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.

ALTER TABLE encuentros
  ADD COLUMN link_replaces_going TINYINT(1) NOT NULL DEFAULT 0 AFTER link_premium;
