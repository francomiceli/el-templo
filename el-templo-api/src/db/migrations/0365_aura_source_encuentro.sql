-- Migration 0365: Aura source type encuentro
-- Fase 219 (D-16, D-17, DP-7, DP-12): fuente nueva para el Aura de tocar
-- Asisto en un encuentro. El monto lo fija cada encuentro (aura_amount), la
-- fila de aura_config es solo el espejo. Fuera del tope diario y de la
-- celebracion.
--
-- Agrega el valor encuentro AL FINAL del enum en las dos tablas de Aura.
-- El nombre fisico de la columna difiere por tabla (mysqlEnum 1er-arg = nombre
-- de columna): source_type en aura_transactions, aura_config_source_type en
-- aura_config.
--
-- aura_config es global (sin override por gimnasio), deuda ya asumida en
-- tenant-tables.ts. La fila sembrada abajo toma tenant_id DEFAULT 1.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

-- ============================================================================
-- Section 1: aura_transactions.source_type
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
    'encuentro'
  ) NOT NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 2: aura_config.aura_config_source_type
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
    'encuentro'
  ) NOT NULL;
--> statement-breakpoint

-- ============================================================================
-- Section 3: Seed de config (espejo del monto por defecto)
-- Idempotente: INSERT IGNORE sobre el unique de aura_config_source_type.
-- ============================================================================

INSERT IGNORE INTO `aura_config` (`aura_config_source_type`, `default_amount`, `description`, `is_active`)
VALUES ('encuentro', 1, 'Anotarse a un encuentro', 1);
