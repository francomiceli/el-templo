-- Migration 0399: exercise_3d_reviews
-- Revision de los ejercicios con cuerpo 3D: el staff marca cada uno como pasa
-- o no pasa, con un comentario opcional.
--
-- Una fila por ejercicio, revision y revisor. Volver a marcar pisa la misma
-- fila (upsert sobre la UNIQUE). Cuando un ejercicio se corrige se le sube la
-- revision en el frontend y vuelve a la cola, sin perder lo marcado antes.
--
-- Nace con tenant_id y strict en el modulo exercises-3d.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. No lleva datos (staging y prod comparten servidor
-- MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

CREATE TABLE `exercise_3d_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tenant_id` int NOT NULL DEFAULT 1,
  `exercise_key` varchar(191) NOT NULL,
  `revision` int NOT NULL DEFAULT 1,
  `reviewer_user_id` int NOT NULL,
  `verdict` enum('pass','fail') NOT NULL,
  `comment` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_exercise_3d_reviews_tenant_key_rev_reviewer` (`tenant_id`, `exercise_key`, `revision`, `reviewer_user_id`),
  CONSTRAINT `fk_exercise_3d_reviews_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`),
  CONSTRAINT `fk_exercise_3d_reviews_reviewer` FOREIGN KEY (`reviewer_user_id`) REFERENCES `users` (`id`)
);
