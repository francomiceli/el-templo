-- Migration 0383: share_pieces, el registro de piezas compartibles
-- Fase 223 (SC-4, D-22): cada pieza que el alumno puede compartir tiene una
-- identidad estable en el servidor, piece_kind mas piece_ref. De esa fila salen
-- el registro de piezas, el Aura que se da una sola vez por pieza y el aviso de
-- estreno que se muestra una sola vez.
--
-- Una fila por alumno y pieza: cuando se le presento, cuando la abrio y cuando
-- toco Compartir (primera y ultima vez, y un contador). piece_kind es varchar y
-- no enum para que las fases siguientes sumen tipos de pieza sin migrar.
-- Si se borra el alumno, sus filas se van.
--
-- Nace con tenant_id y strict en el modulo share.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `share_pieces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `piece_kind` varchar(20) NOT NULL,
  `piece_ref` int NOT NULL,
  `first_presented_at` timestamp NULL DEFAULT NULL,
  `first_opened_at` timestamp NULL DEFAULT NULL,
  `last_opened_at` timestamp NULL DEFAULT NULL,
  `first_shared_at` timestamp NULL DEFAULT NULL,
  `last_shared_at` timestamp NULL DEFAULT NULL,
  `share_count` int NOT NULL DEFAULT 0,
  `last_target` varchar(100) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_share_pieces_tenant_user_piece` (`tenant_id`, `user_id`, `piece_kind`, `piece_ref`),
  KEY `idx_share_pieces_tenant_kind_shared` (`tenant_id`, `piece_kind`, `first_shared_at`),
  CONSTRAINT `fk_share_pieces_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_share_pieces_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
