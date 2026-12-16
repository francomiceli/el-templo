-- Migration 0392: Tu camino nuevo (el primer mes del alumno)
-- Fase 228 (T-01, T-04, T-08, T-10, T-14, T-15, T-16, F-04, T-26, P-05): la
-- base para el splash de bienvenida y los ping pongs del primer mes.
--
-- Seis cosas, en este orden:
--   1. member_profiles suma tres columnas: cuando entro por el camino nuevo,
--      cuando se le ofrecio el splash y el objetivo que eligio. pain_point y
--      onboarding_completed_at NO se tocan.
--   2. Tabla camino_steps: el avance por paso (ofrecido, salteado,
--      completado), aparte del contador viejo de El comienzo.
--   3. Tabla camino_events: una fila por pantalla mostrada, salteada,
--      respondida, completada, con error o la llegada a Mi Templo. Solo
--      inserciones.
--   4. member_logins suma la version de la app y la plataforma.
--   5. Clave de tenant_settings primer_mes.desde solo para El Templo (tenant
--      1): el dia en que corre la migracion en cada base, en hora argentina
--      (UTC menos 3 horas, la Argentina no tiene horario de verano). Sin
--      restar dias. No pisa un valor existente.
--   6. Clave primer_mes.activo con valor 1 para El Templo: queda encendido al
--      desplegar. No pisa un valor existente.
--
-- camino_goal es varchar y no enum: los valores calistenia, fuerza,
-- resistencia y bajar_peso se validan en la API. Las dos tablas nuevas nacen
-- con tenant_id y strict en el modulo camino. Si se borra el alumno, sus
-- filas se van.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

-- ============================================================================
-- Section 1: member_profiles, entrada al camino nuevo, splash y objetivo
-- ============================================================================

ALTER TABLE `member_profiles`
  ADD COLUMN `camino2_entered_at` TIMESTAMP NULL,
  ADD COLUMN `camino2_splash_offered_at` TIMESTAMP NULL,
  ADD COLUMN `camino_goal` VARCHAR(20) NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 2: camino_steps, avance por paso
-- ============================================================================

CREATE TABLE `camino_steps` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `step` tinyint NOT NULL,
  `offered_at` timestamp NULL,
  `skipped_at` timestamp NULL,
  `completed_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_camino_steps_tenant_user_step` (`tenant_id`, `user_id`, `step`),
  CONSTRAINT `fk_camino_steps_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_camino_steps_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint

-- ============================================================================
-- Section 3: camino_events, registro por pantalla (solo inserciones)
-- ============================================================================

CREATE TABLE `camino_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `user_id` int NOT NULL,
  `step` tinyint NULL,
  `screen` tinyint NULL,
  `event` ENUM('shown','skipped','answered','completed','error','reached_home') NOT NULL,
  `choice` varchar(60) NULL,
  `correct` tinyint(1) NULL,
  `error_code` varchar(40) NULL,
  `app_version` varchar(20) NULL,
  `platform` varchar(10) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_camino_events_tenant_created` (`tenant_id`, `created_at`),
  KEY `idx_camino_events_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_camino_events_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_camino_events_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint

-- ============================================================================
-- Section 4: member_logins, version de la app y plataforma
-- ============================================================================

ALTER TABLE `member_logins`
  ADD COLUMN `app_version` VARCHAR(20) NULL,
  ADD COLUMN `platform` VARCHAR(10) NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 5: fecha de arranque de El Templo (tenant 1)
-- Idempotente: WHERE NOT EXISTS, nunca pisa un valor ya cargado.
-- ============================================================================

INSERT INTO `tenant_settings` (`tenant_id`, `setting_key`, `setting_value`)
SELECT 1, 'primer_mes.desde', DATE_FORMAT(DATE(UTC_TIMESTAMP() - INTERVAL 3 HOUR), '%Y-%m-%d')
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_settings` WHERE `tenant_id` = 1 AND `setting_key` = 'primer_mes.desde'
);
--> statement-breakpoint

-- ============================================================================
-- Section 6: interruptor encendido de El Templo (tenant 1)
-- Idempotente: WHERE NOT EXISTS, nunca pisa un valor ya cargado.
-- ============================================================================

INSERT INTO `tenant_settings` (`tenant_id`, `setting_key`, `setting_value`)
SELECT 1, 'primer_mes.activo', '1'
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_settings` WHERE `tenant_id` = 1 AND `setting_key` = 'primer_mes.activo'
);
