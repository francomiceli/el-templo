-- 0380_encuentro_grupos_textos_avisos_restantes.sql
-- Encuentros: textos propios de los otros tres avisos (pedido de Franco, 2026-12-07).
--
-- La 0374 dejo editar tres avisos por encuentro (publicacion, ultimo llamado y
-- recordatorio). Esta suma los tres que faltan, seis columnas nuevas en
-- encuentro_grupos, todas NULL, despues de reminder_push_body:
--      change_push_title / change_push_body       cambio de fecha, hora o lugar
--      cancel_push_title / cancel_push_body       cancelacion de una fecha
--      promoted_push_title / promoted_push_body   "conseguiste lugar" al salir de la lista de espera
--
-- NULL = texto automatico, el de siempre. Titulo y cuerpo se pisan por separado
-- y los textos viven en el GRUPO, igual que los de la 0374, y valen para todas
-- sus fechas. Un texto propio del cambio sale siempre igual, cambie la fecha, la
-- hora o el lugar. Largos: 65 el titulo y 180 el cuerpo, como en la 0374.
--
-- Los encuentros que ya existian quedan en NULL, o sea sin cambios. Solo agrega
-- columnas, no borra ni renombra nada. Staging y prod comparten servidor MySQL,
-- todo DDL commiteado corre contra prod.
--
-- Hand-written: nunca drizzle-kit push/migrate/generate, la tabla _migrations
-- es la unica fuente de verdad.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `encuentro_grupos`
  ADD COLUMN `change_push_title` varchar(65) NULL AFTER `reminder_push_body`,
  ADD COLUMN `change_push_body` varchar(180) NULL AFTER `change_push_title`,
  ADD COLUMN `cancel_push_title` varchar(65) NULL AFTER `change_push_body`,
  ADD COLUMN `cancel_push_body` varchar(180) NULL AFTER `cancel_push_title`,
  ADD COLUMN `promoted_push_title` varchar(65) NULL AFTER `cancel_push_body`,
  ADD COLUMN `promoted_push_body` varchar(180) NULL AFTER `promoted_push_title`;
