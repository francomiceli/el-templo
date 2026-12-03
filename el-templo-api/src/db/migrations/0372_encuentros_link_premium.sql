-- Encuentros: boton del enlace "destacado" (pedido de Franco, 2026-12-03).
--
-- Una columna nueva en encuentros, por fecha, igual que link_url y link_label:
--   link_premium  TINYINT(1) NOT NULL DEFAULT 0
--       0 = el boton del enlace se ve claro (el de siempre)
--       1 = se ve oscuro, como la card de arriba de Mi Templo
--       Sin enlace cargado no cambia nada.
--
-- Los encuentros que ya existian quedan con el boton claro.
-- Solo agrega una columna, no borra ni renombra nada.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.

ALTER TABLE encuentros
  ADD COLUMN link_premium TINYINT(1) NOT NULL DEFAULT 0 AFTER link_label;
