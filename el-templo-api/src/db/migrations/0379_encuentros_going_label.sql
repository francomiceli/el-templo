-- Encuentros: el boton de anotarse deja de decir "Voy" y su texto se puede editar (pedido de Franco, 2026-12-07).
--
-- Una columna nueva en encuentros, por fecha, igual que link_label:
--   going_label  VARCHAR(40) NULL
--       NULL = el texto por defecto ("Quiero ir"), que vive en las apps y no en la API
--       texto = lo que el admin escribio para el boton de anotarse de ese encuentro
--       Vacio o solo espacios se guarda como NULL (lo limpia la API).
--
-- Los encuentros que ya existian quedan en NULL, o sea "Quiero ir".
-- Solo agrega una columna, no borra ni renombra nada.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.

ALTER TABLE encuentros
  ADD COLUMN going_label VARCHAR(40) NULL AFTER link_replaces_going;
