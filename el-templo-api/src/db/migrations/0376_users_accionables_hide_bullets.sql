-- Fase 222 (D-18): preferencia del profe "Ocultar viñetas" de los accionables.
-- Se guarda por usuario en el servidor para que lo siga entre el celular y la
-- compu. Solo tiene sentido para staff, pero la columna vive en users.
-- Número 0376 porque origin/master y origin/staging ya ocupan hasta la 0375.
-- Escrita a mano (db:generate está roto por drift previo, ver el skill
-- el-templo-db-migrations). Sin punto y coma en los comentarios.
ALTER TABLE `users` ADD COLUMN `accionables_hide_bullets` boolean NOT NULL DEFAULT false AFTER `can_give_aura`;
