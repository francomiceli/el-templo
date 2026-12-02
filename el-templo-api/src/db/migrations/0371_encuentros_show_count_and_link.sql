-- Encuentros: "mostrar cuantos van" y enlace externo (decisiones de Franco, 2026-12-02).
--
-- Tres columnas nuevas en encuentros, por fecha, igual que what_to_bring:
--   show_going_count  TINYINT(1) NOT NULL DEFAULT 1
--       1 = el alumno ve cuantos van (comportamiento de siempre)
--       0 = ve las caras y solo la palabra "van", sin el numero
--       Solo tiene sentido en un encuentro sin cupo. El servidor guarda 1 cuando hay cupo.
--   link_url          VARCHAR(500) NULL
--       Enlace externo (por ejemplo comprar entradas). La API solo acepta https.
--   link_label        VARCHAR(40) NULL
--       Texto del boton. Vacio = la app muestra "Comprar entradas".
--
-- Los encuentros que ya existian quedan mostrando el numero y sin enlace.
-- Solo agrega columnas, no borra ni renombra nada.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.

ALTER TABLE encuentros
  ADD COLUMN show_going_count TINYINT(1) NOT NULL DEFAULT 1 AFTER capacity,
  ADD COLUMN link_url VARCHAR(500) NULL AFTER what_to_bring,
  ADD COLUMN link_label VARCHAR(40) NULL AFTER link_url;
