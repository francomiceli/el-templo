-- 0375_vaciar_fechas_nacimiento_imposibles.sql
-- 2026-12-03, pedido de Franco: fechas de nacimiento imposibles.
--
-- El selector de fecha del admin abre en el año actual. Si el staff elegia el
-- dia y no tocaba el año, quedaba el año del alta como año de nacimiento
-- (28/04/2026, 02/12/2026). En prod habia unos 380 alumnos asi (7 activos) y
-- 8 con años absurdos (62, 984, 1111, 1875). La comunidad los trata como
-- menores de 18: quedan ocultos y ven un solo interruptor bloqueado.
--
-- Decision de Franco: dejar esas fechas vacias. Sin fecha el alumno cuenta
-- como adulto (fase 214 D-47) y el staff carga la real cuando la tenga.
-- Misma regla que la validacion nueva del alta y la edicion
-- (src/modules/members/date-of-birth.ts): menos de 10 o mas de 110 años.
--
-- Idempotente: una segunda pasada no encuentra filas. Solo toca
-- users.date_of_birth (updated_at se mueve por ON UPDATE, es esperado).
-- Hand-written: nunca drizzle-kit push/migrate/generate.

UPDATE `users`
SET `date_of_birth` = NULL
WHERE `date_of_birth` IS NOT NULL
  AND (
    `date_of_birth` > DATE_SUB(CURDATE(), INTERVAL 10 YEAR)
    OR `date_of_birth` <= DATE_SUB(CURDATE(), INTERVAL 111 YEAR)
  );
