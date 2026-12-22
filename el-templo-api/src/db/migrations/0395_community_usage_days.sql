-- Migration 0395: community_usage_days
-- Fase 230 (medicion de comunidad): quien usa las funciones de comunidad, por
-- dia y desde que plataforma.
--
-- Una fila por alumno, dia, funcion, referencia y plataforma, con contador de
-- usos. platform no admite NULL (sin_dato cuando no hay) y ref_id vale 0 cuando
-- no aplica, porque con NULL en una UNIQUE el upsert duplicaria filas. event es
-- un varchar validado en codigo y no un enum, para que sumar un evento no pida
-- migracion.
--
-- Nace con tenant_id y strict en el modulo community-usage. No guarda ningun
-- dato personal nuevo. Si se borra el alumno, sus filas se van.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. No lleva datos (staging y prod comparten servidor
-- MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `community_usage_days` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `local_date` date NOT NULL,
  `event` varchar(30) NOT NULL,
  `ref_id` int NOT NULL DEFAULT 0,
  `platform` varchar(10) NOT NULL,
  `use_count` int NOT NULL DEFAULT 1,
  `first_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `app_version` varchar(20) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_community_usage_days_tenant_user_day_use` (`tenant_id`, `user_id`, `local_date`, `event`, `ref_id`, `platform`),
  KEY `idx_community_usage_days_tenant_day` (`tenant_id`, `local_date`),
  CONSTRAINT `fk_community_usage_days_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_community_usage_days_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
