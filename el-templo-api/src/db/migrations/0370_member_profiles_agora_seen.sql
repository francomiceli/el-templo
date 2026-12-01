-- 0370_member_profiles_agora_seen.sql
-- Fase 221 Agora (D-24, Propuesta 8, DP-13).
--
-- member_profiles suma una columna:
--   agora_seen_at   la ultima vez que el alumno entro a Agora con la lista de
--                   encuentros cargada. Sirve para el punto de aviso del boton
--                   y para la palabra Nuevo: un encuentro publicado en o despues
--                   de esa marca es nuevo para el alumno
--
-- A diferencia de community_notice_seen_at, que se guarda una sola vez, esta
-- marca se pisa en cada entrada. NULL significa que el alumno nunca entro y por
-- eso no hay relleno: para quien nunca entro cuentan todos los proximos.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.
-- Solo columna, sin datos.

ALTER TABLE member_profiles
  ADD COLUMN agora_seen_at TIMESTAMP NULL;
