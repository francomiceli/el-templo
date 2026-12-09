-- Migration 0384: cuenta de Instagram de cada sede (branches.instagram_handle)
-- Fase 223 (D-16): la imagen de invitacion que el alumno comparte dice envialo a
-- y la cuenta de Instagram de SU sede. La cuenta se guarda sin arroba y la carga
-- el dueno o un admin desde el admin, sede por sede. NULL = la sede no tiene
-- cuenta cargada y la imagen no la nombra.
--
-- Cero datos: las cuentas reales las carga el staff desde el admin, no van en
-- una migracion. La columna nace vacia en todas las sedes.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad (staging y prod comparten servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `branches` ADD COLUMN `instagram_handle` varchar(30) NULL;
