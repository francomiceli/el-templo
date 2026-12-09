-- Migration 0382: codigo de invitacion legible NOMBRE-APELLIDO (fase 223, D-26 y D-28)
-- El codigo de hoy es PREFIJO-XXXX y cabe en varchar(16). NOMBRE-APELLIDO-N puede
-- llegar a 24 caracteres (10 + guion + 10 + guion + sufijo de hasta 2 cifras),
-- el mismo tope que ya aceptan el servidor y la app. Esta migracion NO cambia el
-- codigo de ningun alumno: solo ensancha la columna y guarda el codigo de hoy en
-- referral_code_legacy, que sirve de alias para que un link ya enviado siga
-- entrando. El renombre a NOMBRE-APELLIDO lo hace el codigo de la aplicacion y la
-- regla del nombre vive solo en TypeScript (referrals/name-code.ts).
--
-- Sin ALGORITHM explicito: users tiene pocos miles de filas y reconstruir la tabla
-- tarda milisegundos. El UPDATE es idempotente por su WHERE.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `users` MODIFY COLUMN `referral_code` varchar(24) NULL;

ALTER TABLE `users` ADD COLUMN `referral_code_legacy` varchar(16) NULL;

ALTER TABLE `users` ADD INDEX `idx_users_tenant_referral_code_legacy` (`tenant_id`, `referral_code_legacy`);

UPDATE `users` SET `referral_code_legacy` = `referral_code` WHERE `referral_code` IS NOT NULL AND `referral_code_legacy` IS NULL;
