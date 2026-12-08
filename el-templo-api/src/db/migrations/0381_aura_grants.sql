-- Migration 0381: Aura que da el gimnasio (El Templo) a alumnos elegidos
-- Pedido de Franco 2026-12-08: en Gerencia, Comunidad, pestana Aura, el dueno o
-- un admin elige uno o varios alumnos activos, una cantidad y un motivo escrito
-- a mano. El alumno ve que se la dio el gimnasio, nunca quien del staff.
--
-- Una fila por alumno y entrega. Las filas de una misma entrega comparten
-- batch_key. El libro de Aura acredita cada fila con source_type
-- manual_adjustment, reference_type aura_grant y reference_id igual al id de
-- esta tabla (la anulacion con aura_grant_void). Sin valores nuevos de enum.
--
-- granted_by_user_id y voided_by_user_id quedan para auditoria del staff y
-- pasan a NULL si se borra esa cuenta. Si se borra el alumno, sus filas se van.
--
-- Nace con tenant_id y strict en el modulo aura-gifts.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `aura_grants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `batch_key` char(36) NOT NULL,
  `user_id` int NOT NULL,
  `granted_by_user_id` int NULL,
  `amount` int NOT NULL,
  `reason` varchar(150) NOT NULL,
  `aura_grant_status` enum('vigente','anulado') NOT NULL DEFAULT 'vigente',
  `voided_by_user_id` int NULL,
  `voided_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_aura_grants_tenant_batch_user` (`tenant_id`, `batch_key`, `user_id`),
  KEY `idx_aura_grants_tenant_created` (`tenant_id`, `created_at`),
  KEY `idx_aura_grants_tenant_user` (`tenant_id`, `user_id`),
  CONSTRAINT `fk_aura_grants_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_aura_grants_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_aura_grants_granted_by` FOREIGN KEY (`granted_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_aura_grants_voided_by` FOREIGN KEY (`voided_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
);
