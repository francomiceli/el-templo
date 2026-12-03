-- 0374_encuentro_avisos_y_borradores.sql
-- Hotfix de Comunidad (pedido de Franco, 2026-12-03): textos propios de los
-- avisos de un encuentro y borradores del asistente.
--
-- 1) Textos de los avisos. Hoy los tres avisos que salen solos (al publicar,
--    ultimo llamado y recordatorio) tienen texto fijo y el admin no ve que se
--    manda. Seis columnas nuevas en encuentro_grupos, todas NULL:
--      publish_push_title / publish_push_body       aviso de publicacion
--      last_call_push_title / last_call_push_body   ultimo llamado (3 dias antes)
--      reminder_push_title / reminder_push_body     recordatorio (dia anterior)
--    NULL = texto automatico, el de siempre. Titulo y cuerpo se pisan por
--    separado: se puede personalizar solo el titulo. Los textos viven en el
--    GRUPO (como notify_on_publish) y valen para todas sus fechas. Los
--    encuentros ya publicados quedan con NULL, o sea sin cambios.
--    Largos: 65 el titulo y 180 el cuerpo, lo que entra comodo en una
--    notificacion del telefono.
--
-- 2) Borradores. Tabla nueva encuentro_borradores: el admin guarda el
--    asistente a medias en el servidor (lo ve cualquier admin del gimnasio) y
--    lo publica despues. gym-owned y strict en el modulo `encuentros`.
--      title   copia de form.title para listar (hasta 80, NULL si no hay)
--      form    el formulario del asistente tal cual, opaco para el servidor
--      created_by / updated_by   FK a users con ON DELETE SET NULL, borrar un
--                                usuario nunca da un 500
--    Indice (tenant_id, updated_at) para listar del mas nuevo al mas viejo.
--    Publicar un borrador lo borra en la misma transaccion del alta.
--
-- Cero datos y solo agrega: no borra ni renombra nada. Staging y prod comparten
-- servidor MySQL, todo DDL commiteado corre contra prod.
--
-- Hand-written: nunca drizzle-kit push/migrate/generate, la tabla _migrations
-- es la unica fuente de verdad.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `encuentro_grupos`
  ADD COLUMN `publish_push_title` varchar(65) NULL AFTER `publish_push_queued_at`,
  ADD COLUMN `publish_push_body` varchar(180) NULL AFTER `publish_push_title`,
  ADD COLUMN `last_call_push_title` varchar(65) NULL AFTER `publish_push_body`,
  ADD COLUMN `last_call_push_body` varchar(180) NULL AFTER `last_call_push_title`,
  ADD COLUMN `reminder_push_title` varchar(65) NULL AFTER `last_call_push_body`,
  ADD COLUMN `reminder_push_body` varchar(180) NULL AFTER `reminder_push_title`;
--> statement-breakpoint
CREATE TABLE `encuentro_borradores` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `title` varchar(80) NULL,
  `form` json NOT NULL,
  `created_by` int NULL,
  `updated_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_encuentro_borradores_tenant_updated` (`tenant_id`, `updated_at`),
  CONSTRAINT `fk_encuentro_borradores_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_encuentro_borradores_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_encuentro_borradores_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
);
