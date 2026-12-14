-- 0390_absence_followups.sql
-- Ausentes 7+ dias (pedido de Franco, 2026-12-14): seguimiento por socio en el tab
-- Inactivos de Reportes, con el mismo contador de mensajes 0-4 que Renovaciones.
--
-- El seguimiento queda atado al EPISODIO de ausencia, no al socio: la clave es
-- (tenant, socio, absent_since), donde absent_since es el dia de su ultima asistencia
-- (o el inicio de la membresia si nunca vino). Si el socio vuelve a venir, su
-- absent_since cambia y la fila vieja deja de aplicar sola, sin jobs ni limpiezas: si
-- vuelve a faltar, arranca de cero. Las filas viejas quedan como historial.
--
-- Tabla nueva vacia, sin datos de prod que tocar.
--
-- Staging y prod comparten servidor MySQL, todo lo commiteado corre contra prod.
--
-- Hand-written: nunca drizzle-kit push/migrate/generate, la tabla _migrations es
-- la unica fuente de verdad.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `absence_followups` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `absent_since` date NOT NULL,
  `message_count` tinyint NOT NULL DEFAULT 0,
  `last_message_at` timestamp NULL,
  `updated_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_absence_followups_tenant_user_since` (`tenant_id`, `user_id`, `absent_since`),
  CONSTRAINT `fk_absence_followups_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `absence_followups_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `absence_followups_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
);
