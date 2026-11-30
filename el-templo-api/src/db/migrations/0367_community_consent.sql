-- 0367_community_consent.sql
-- Fase 219.1 Consentimiento de la comunidad (milestone Comunidad 2).
-- Decisiones D-04, D-16, D-23 de 219.1-CONTEXT.md y DP-1, DP-2, DP-8, DP-9, DP-22
-- de 219.1-DECISIONES-PLANIFICADOR.md.
--
-- member_profiles suma 5 columnas:
--   community_consent           ultima respuesta al pop-up, de cualquier version
--                               del texto (acepto o no_acepto). NULL = nunca respondio
--   community_consent_version   version del texto de esa respuesta
--   community_consent_at        cuando respondio
--   community_prior_shown       1 si el alumno ya habia elegido mostrarse ANTES de
--                               esta fase (D-23). Es una foto tomada en esta
--                               migracion y nadie la escribe despues
--   community_ficha_hidden_at   cuando el alumno quito la foto de ficha (DP-22)
--
-- community_consent_log es el historial de consentimiento (D-04, VIS-06). Una
-- fila por cada respuesta al pop-up (popup), por cada cambio desde Perfil (perfil)
-- y por cada alumno que ya habia elegido algo antes de la fase (migracion). Nace
-- con tenant_id y strict (modulo scheduling). El historial solo crece: el codigo
-- unicamente inserta, nunca actualiza ni borra filas. Al borrar la cuenta desde
-- la app la fila de users se anonimiza y no se borra, asi que el historial queda
-- como prueba de la eleccion sin datos personales (DP-40). La cascada de la FK a
-- users solo actua si una fila de users se borra de verdad, por ejemplo la
-- limpieza de los tests. branch_id no lleva FK: es la foto de la sede del momento
-- (DP-38).
--
-- Backfill de la foto previa (D-23, DP-8, DP-9): community_prior_shown queda en 1
-- para el alumno adulto que habia elegido mostrarse (community_visible = 1 y el
-- general no apagado). Se toma aca porque despues del lanzamiento un
-- community_visible = 1 puede venir del pop-up y ya no distingue la eleccion
-- vieja. La edad se mira con la fecha del servidor MySQL (CURDATE) y un alumno sin
-- fecha de nacimiento cuenta como adulto. Un menor que se mostraba NO se marca
-- (D-14). El staff queda afuera (solo role member).
--
-- Historial inicial (D-04, DP-8): una fila migracion por cada alumno que habia
-- elegido algo (cualquiera de las tres partes distinta de NULL), con las tres
-- preferencias tal como estaban, la sede y el pais del momento. Una base sin esas
-- filas no inserta nada.
--
-- Idempotente: el UPDATE exige community_prior_shown = 0 y el INSERT exige que
-- no exista ya una fila migracion del alumno. Correrlo dos veces no duplica filas
-- ni cambia marcas.
--
-- Cero datos de prueba: staging y prod comparten servidor MySQL, todo DDL
-- commiteado corre contra prod.
--
-- Hand-written: nunca drizzle-kit push/migrate/generate, la tabla _migrations
-- es la unica fuente de verdad.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE member_profiles
  ADD COLUMN community_consent ENUM('acepto','no_acepto') NULL,
  ADD COLUMN community_consent_version VARCHAR(32) NULL,
  ADD COLUMN community_consent_at TIMESTAMP NULL,
  ADD COLUMN community_prior_shown TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN community_ficha_hidden_at TIMESTAMP NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_consent_log` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `source` enum('popup','perfil','migracion') NOT NULL,
  `answer` enum('acepto','no_acepto') NULL,
  `general` tinyint(1) NULL,
  `attendees` tinyint(1) NULL,
  `olimpo` tinyint(1) NULL,
  `text_version` varchar(32) NULL,
  `text_hash` char(64) NULL,
  `app_version` varchar(32) NULL,
  `branch_id` int NULL,
  `country` varchar(2) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_community_consent_log_tenant_user_created` (`tenant_id`, `user_id`, `created_at`),
  CONSTRAINT `fk_community_consent_log_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_community_consent_log_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint
UPDATE member_profiles mp JOIN users u ON u.id = mp.user_id AND u.tenant_id = mp.tenant_id SET mp.community_prior_shown = 1 WHERE mp.community_prior_shown = 0 AND mp.community_visible = 1 AND (mp.community_general IS NULL OR mp.community_general = 1) AND u.role = 'member' AND (u.date_of_birth IS NULL OR u.date_of_birth <= DATE_SUB(CURDATE(), INTERVAL 18 YEAR));
--> statement-breakpoint
INSERT INTO community_consent_log (tenant_id, user_id, source, general, attendees, olimpo, branch_id, country) SELECT mp.tenant_id, mp.user_id, 'migracion', mp.community_general, mp.community_visible, mp.community_olimpo, u.branch_id, b.country FROM member_profiles mp JOIN users u ON u.id = mp.user_id AND u.tenant_id = mp.tenant_id LEFT JOIN branches b ON b.id = u.branch_id AND b.tenant_id = u.tenant_id WHERE u.role = 'member' AND (mp.community_visible IS NOT NULL OR mp.community_general IS NOT NULL OR mp.community_olimpo IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM community_consent_log l WHERE l.tenant_id = mp.tenant_id AND l.user_id = mp.user_id AND l.source = 'migracion');
