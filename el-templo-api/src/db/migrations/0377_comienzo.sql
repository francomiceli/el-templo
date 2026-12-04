-- Migration 0377: El comienzo
-- Fase 222.1 (D-10, D-11, DP-3, DP-4, DP-5): la base para las siete secciones
-- de "El comienzo" que el alumno nuevo lee a su ritmo.
--
-- Cuatro cosas, en este orden:
--   1. member_profiles suma el avance: cuantas secciones leyo, cuantas clases
--      llevaba cuando leyo la ultima, cuando termino y cuando vio el cierre.
--   2. Fuente de Aura nueva comienzo (+20 una sola vez al terminar), AL FINAL
--      del enum de aura_transactions y de aura_config. Queda fuera del Olimpo,
--      fuera del tope diario y dentro de la celebracion (DP-5).
--   3. Fila espejo en aura_config con el monto de 20. El monto real sale de
--      AURA_AMOUNTS en codigo, la fila es solo el espejo.
--   4. Clave de tenant_settings comienzo.desde solo para El Templo (tenant 1):
--      la fecha desde la cual un alumno que empezo ve la tarjeta. Se calcula el
--      dia que corre la migracion en cada base, staging y produccion por
--      separado, como hoy en hora argentina menos 29 dias (UTC menos 3 horas,
--      la Argentina no tiene horario de verano). No pisa un valor existente.
--
-- El nombre fisico de la columna del enum difiere por tabla (mysqlEnum
-- 1er-arg = nombre de columna): source_type en aura_transactions,
-- aura_config_source_type en aura_config.
--
-- aura_config es global (sin override por gimnasio), deuda ya asumida en
-- tenant-tables.ts. La fila sembrada toma tenant_id DEFAULT 1.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

-- ============================================================================
-- Section 1: member_profiles, avance de El comienzo
-- ============================================================================

ALTER TABLE `member_profiles`
  ADD COLUMN `comienzo_read_count` INT NOT NULL DEFAULT 0,
  ADD COLUMN `comienzo_classes_at_last_read` INT NULL,
  ADD COLUMN `comienzo_completed_at` TIMESTAMP NULL,
  ADD COLUMN `comienzo_closed_at` TIMESTAMP NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 2: aura_transactions.source_type
-- ============================================================================

ALTER TABLE `aura_transactions`
  MODIFY COLUMN `source_type` ENUM(
    'training_completion',
    'attendance',
    'streak_bonus',
    'referral',
    'subscription_discount',
    'manual_adjustment',
    'challenge',
    'social',
    'goal_plan_completion',
    'onboarding_completion',
    'program_week_completion',
    'program_completion',
    'tenure_milestone',
    'extra_block',
    'stretch',
    'profile_photo',
    'encuentro',
    'comienzo'
  ) NOT NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 3: aura_config.aura_config_source_type
-- ============================================================================

ALTER TABLE `aura_config`
  MODIFY COLUMN `aura_config_source_type` ENUM(
    'training_completion',
    'attendance',
    'streak_bonus',
    'referral',
    'subscription_discount',
    'manual_adjustment',
    'challenge',
    'social',
    'goal_plan_completion',
    'onboarding_completion',
    'program_week_completion',
    'program_completion',
    'tenure_milestone',
    'extra_block',
    'stretch',
    'profile_photo',
    'encuentro',
    'comienzo'
  ) NOT NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 4: Seed de config (espejo del monto por defecto)
-- Idempotente: INSERT IGNORE sobre el unique de aura_config_source_type.
-- ============================================================================

INSERT IGNORE INTO `aura_config` (`aura_config_source_type`, `default_amount`, `description`, `is_active`)
VALUES ('comienzo', 20, 'Terminar Tu camino empieza acá', 1);
--> statement-breakpoint

-- ============================================================================
-- Section 5: fecha de corte de El Templo (tenant 1)
-- Idempotente: WHERE NOT EXISTS, nunca pisa un valor ya cargado.
-- ============================================================================

INSERT INTO `tenant_settings` (`tenant_id`, `setting_key`, `setting_value`)
SELECT 1, 'comienzo.desde', DATE_FORMAT(DATE(UTC_TIMESTAMP() - INTERVAL 3 HOUR) - INTERVAL 29 DAY, '%Y-%m-%d')
WHERE NOT EXISTS (
  SELECT 1 FROM `tenant_settings` WHERE `tenant_id` = 1 AND `setting_key` = 'comienzo.desde'
);
