-- Migration 0387: olimpo_podiums, los puestos del Olimpo al cerrar cada periodo
-- Fase 226 (D-07, D-08): hoy el Olimpo se recalcula en cada pedido y los
-- puestos no quedan guardados en ningun lado. Esta tabla guarda una fila por
-- alumno y por periodo cerrado (semana o mes) en el que quedo entre los 3
-- primeros de su sede. De estas filas sale el podio que el alumno puede
-- mostrar y compartir en Mis hazanas.
--
-- period_kind es varchar y no enum: vale week o month. period_start es la
-- fecha LOCAL de la zona del gimnasio, el lunes de la semana o el dia 1 del
-- mes. branch_id es la sede del alumno al momento del cierre. podium_place
-- vale 1, 2 o 3, y no se llama como la palabra reservada de MySQL 8.
-- Un alumno tiene a lo sumo una fila por periodo: guardar dos veces el mismo
-- cierre no duplica. Si se borra el alumno, sus filas se van.
--
-- Nace con tenant_id y strict en el modulo olimpo.
--
-- Cero datos: la migracion no trae filas, todos arrancan en x0 y los puestos
-- se guardan desde el primer cierre posterior al deploy.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `olimpo_podiums` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `period_kind` varchar(5) NOT NULL,
  `period_start` date NOT NULL,
  `branch_id` int NOT NULL,
  `podium_place` tinyint unsigned NOT NULL,
  `aura` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_olimpo_podiums_tenant_period_user` (`tenant_id`, `period_kind`, `period_start`, `user_id`),
  KEY `idx_olimpo_podiums_tenant_user` (`tenant_id`, `user_id`, `period_start`),
  CONSTRAINT `fk_olimpo_podiums_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_olimpo_podiums_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_olimpo_podiums_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
);
