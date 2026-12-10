-- Migration 0385: invitation_link_opens e invitation_fallbacks
-- Fase 224 (D-15 y D-11): la llegada del invitado por el link de una pieza.
--
-- invitation_link_opens es un contador por alumno, pieza y dia: cuantas veces
-- se abrio el link que compartio un alumno. NO guarda ningun dato del
-- visitante (ni IP, ni user agent, ni nada): solo alumno, pieza, dia y total.
-- piece_kind y piece_ref no admiten NULL (piece_kind none y piece_ref 0 cuando
-- no hay pieza) porque con NULL en una UNIQUE el upsert duplicaria filas.
--
-- invitation_fallbacks anota que alguien llego por un alumno que no pudo
-- invitarlo, con el motivo: sin cupo en el mes o sin membresia vigente. Una
-- fila por invitado y por alumno que lo trajo.
--
-- Las dos nacen con tenant_id y strict en el modulo referrals. Si se borra el
-- alumno (o el invitado), sus filas se van.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `invitation_link_opens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `inviter_id` int NOT NULL,
  `piece_kind` varchar(20) NOT NULL,
  `piece_ref` int NOT NULL DEFAULT 0,
  `opened_on` date NOT NULL,
  `open_count` int NOT NULL DEFAULT 1,
  `first_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_opened_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invitation_link_opens_tenant_inviter_piece_day` (`tenant_id`, `inviter_id`, `piece_kind`, `piece_ref`, `opened_on`),
  KEY `idx_invitation_link_opens_tenant_day` (`tenant_id`, `opened_on`),
  CONSTRAINT `fk_invitation_link_opens_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_invitation_link_opens_inviter` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

CREATE TABLE `invitation_fallbacks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `invitee_user_id` int NOT NULL,
  `inviter_id` int NOT NULL,
  `reason` enum('inviter_quota_exhausted','inviter_not_member') NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invitation_fallbacks_tenant_invitee_inviter` (`tenant_id`, `invitee_user_id`, `inviter_id`),
  KEY `idx_invitation_fallbacks_tenant_created` (`tenant_id`, `created_at`),
  CONSTRAINT `fk_invitation_fallbacks_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_invitation_fallbacks_invitee` FOREIGN KEY (`invitee_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_invitation_fallbacks_inviter` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
