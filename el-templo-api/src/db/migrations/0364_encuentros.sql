-- 0364_encuentros.sql
-- Fase 219 Encuentros (milestone Comunidad 2): tablas de los encuentros.
-- Decisiones D-01, D-03, D-06, D-11, D-29 de 219-CONTEXT.md y DP-1, DP-2 de
-- 219-DECISIONES-PLANIFICADOR.md.
--
-- Tres tablas gym-owned que nacen strict (modulo `encuentros`):
--   encuentro_grupos: lo que se fija al publicar y no se edita despues (modo de
--     anotacion, horario de Reservas vinculado, monto de Aura, quien puede
--     anotarse, aviso de publicacion). Une las fechas de un mismo encuentro.
--   encuentros: cada fecha es un encuentro (D-29), con sus propios datos
--     editables, su estado y su marca de cambio. Su id es el de /encuentros/:id.
--   encuentro_inscripciones: una fila por cada vez que alguien se anota.
--
-- live_slot es una columna generada VIRTUAL: vale 1 mientras la inscripcion esta
-- viva (asiste o espera) y NULL cuando es baja. Dentro del UNIQUE
-- (tenant_id, encuentro_id, user_id, live_slot) MySQL permite varios NULL, asi
-- que solo choca una segunda inscripcion VIVA del mismo alumno a la misma fecha.
-- Las bajas quedan como historial y el alumno puede volver a anotarse con una
-- fila nueva. Mismo modelo que bookings.active_slot de la 0360. Los valores del
-- CASE coinciden con el enum de status de esta misma tabla.
--
-- Cascadas: encuentros.group_id y encuentro_inscripciones.encuentro_id llevan
-- ON DELETE CASCADE (borrar un grupo borra sus fechas y sus anotados).
-- encuentro_inscripciones.user_id lleva CASCADE: la fila es un dato propio del
-- alumno y se va con la cuenta (como aura_gifts y member_photos). schedule_id y
-- created_by llevan SET NULL: borrar un horario o un usuario nunca da un 500.
-- encuentros.branch_id NO lleva cascada: no se borra una sede que tenga
-- encuentros.
--
-- Cero datos: staging y prod comparten servidor MySQL, todo DDL commiteado
-- corre contra prod.
--
-- Hand-written: nunca drizzle-kit push/migrate/generate, la tabla _migrations
-- es la unica fuente de verdad.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `encuentro_grupos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `signup_mode` enum('asisto','reservable') NOT NULL DEFAULT 'asisto',
  `schedule_id` int NULL,
  `aura_amount` tinyint NOT NULL DEFAULT 1,
  `who_can_join` enum('activos','todos') NOT NULL DEFAULT 'activos',
  `notify_on_publish` tinyint(1) NOT NULL DEFAULT 1,
  `publish_push_queued_at` timestamp NULL DEFAULT NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_encuentro_grupos_tenant_push` (`tenant_id`, `publish_push_queued_at`),
  CONSTRAINT `fk_encuentro_grupos_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_encuentro_grupos_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `schedules` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_encuentro_grupos_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `encuentros` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `group_id` int NOT NULL,
  `title` varchar(80) NOT NULL,
  `description` varchar(600) NOT NULL,
  `what_to_bring` varchar(200) NULL,
  `cover_kind` enum('dibujo','foto') NOT NULL DEFAULT 'dibujo',
  `cover_key` varchar(20) NULL,
  `cover_url` varchar(500) NULL,
  `encuentro_date` date NOT NULL,
  `start_time` varchar(5) NOT NULL,
  `arrival_time` varchar(5) NULL,
  `branch_id` int NULL,
  `place_name` varchar(80) NULL,
  `place_address` varchar(120) NULL,
  `capacity` int NULL,
  `scope_branch_ids` json NOT NULL,
  `timezone` varchar(50) NOT NULL,
  `status` enum('activo','cancelado') NOT NULL DEFAULT 'activo',
  `cancelled_at` timestamp NULL DEFAULT NULL,
  `changed_fields` json NULL,
  `changed_at` timestamp NULL DEFAULT NULL,
  `previous_place` varchar(200) NULL,
  `reminder_queued_at` timestamp NULL DEFAULT NULL,
  `last_call_queued_at` timestamp NULL DEFAULT NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_encuentros_tenant_date` (`tenant_id`, `encuentro_date`),
  KEY `idx_encuentros_tenant_group` (`tenant_id`, `group_id`),
  CONSTRAINT `fk_encuentros_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_encuentros_group` FOREIGN KEY (`group_id`) REFERENCES `encuentro_grupos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_encuentros_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `fk_encuentros_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `encuentro_inscripciones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `encuentro_id` int NOT NULL,
  `user_id` int NOT NULL,
  `status` enum('asiste','espera','baja') NOT NULL,
  `waitlist_position` int NULL,
  `signed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `promoted_at` timestamp NULL DEFAULT NULL,
  `left_at` timestamp NULL DEFAULT NULL,
  `live_slot` tinyint GENERATED ALWAYS AS (CASE WHEN `status` IN ('asiste', 'espera') THEN 1 ELSE NULL END) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_encuentro_inscripciones_tenant_live` (`tenant_id`, `encuentro_id`, `user_id`, `live_slot`),
  KEY `idx_encuentro_inscripciones_tenant_enc_status` (`tenant_id`, `encuentro_id`, `status`),
  KEY `idx_encuentro_inscripciones_tenant_user` (`tenant_id`, `user_id`),
  CONSTRAINT `fk_encuentro_inscripciones_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_encuentro_inscripciones_encuentro` FOREIGN KEY (`encuentro_id`) REFERENCES `encuentros` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_encuentro_inscripciones_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
