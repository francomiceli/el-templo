-- 0363_member_profiles_community_parts.sql
-- Fase 218 Cimientos de visibilidad por partes (D-02, D-08, D-10).
--
-- member_profiles suma 2 columnas para las otras dos partes de la visibilidad
-- del alumno. La tercera, community_visible (quienes van), ya existia desde la
-- 0347 y no cambia:
--   community_general   interruptor general. NULL significa prendido. 0 significa
--                       que el alumno no aparece en ninguna lista y tampoco las ve
--   community_olimpo    aparecer en el Olimpo. NULL significa que rige la regla por
--                       defecto (adulto y sede argentina). Un menor nunca aparece
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
--
-- Backfill (D-08), dato de prod al 2026-11-26: 6 alumnos habian elegido ocultarse
-- (community_visible = 0). Quedan con el general y el Olimpo apagados y se
-- CONSERVA community_visible en 0. No se borra ningun dato: asi el codigo anterior,
-- que solo lee esa columna, los sigue ocultando entre migrar y reiniciar y tras un
-- rollback del deploy.
--
-- Quienes eligieron mostrarse no se tocan. Su Olimpo queda en NULL, o sea la regla
-- por defecto, y los 10 alumnos de Espana que eligieron mostrarse quedan fuera del
-- Olimpo (D-10). Quienes nunca eligieron tampoco cambian.
--
-- El UPDATE no hace nada en una base sin esas filas y es idempotente: la segunda
-- corrida ya no encuentra filas con community_general en NULL entre los ocultos.

ALTER TABLE member_profiles
  ADD COLUMN community_general TINYINT(1) NULL,
  ADD COLUMN community_olimpo TINYINT(1) NULL;

UPDATE member_profiles SET community_general = 0, community_olimpo = 0 WHERE community_visible = 0 AND community_general IS NULL;
