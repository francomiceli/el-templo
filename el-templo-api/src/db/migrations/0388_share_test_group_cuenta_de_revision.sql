-- Migration 0388: la cuenta de revision de las tiendas entra sola al grupo de prueba de compartir
-- Milestone compartir logros (fase 227, D-13 a D-17). Pedido de Franco, 2026-12-14.
--
-- Compartir arranca CERRADO para todos: solo comparten los alumnos de la lista
-- share.test_group de su gimnasio (o todos, si se prende share.open_to_all).
-- La cuenta con la que Apple y Google revisan la app es un alumno mas, asi que si
-- nadie la carga a mano los revisores abren la app y no ven nada de compartir.
-- Esta migracion la deja cargada desde el deploy, sin depender de la memoria de nadie.
--
-- Que hace: busca la cuenta por su mail (review@eltemplo.org, rol member) y suma
-- su id a la lista share.test_group del gimnasio de esa cuenta.
--   - Sin fila previa: crea la lista con ese solo id.
--   - Con una lista valida: agrega el id si no estaba, y si ya estaba no toca nada.
--   - Con un valor que no es una lista JSON: lo reemplaza por la lista con ese solo id
--     (un valor asi ya se leia como lista vacia).
--   - Si la cuenta no existe en esta base (local, tests): no hace nada.
--
-- Nunca se usa un id fijo: el id sale de la busqueda por mail, en cada base por separado.
-- Se puede correr mas de una vez sin duplicar. No toca share.open_to_all.
-- Despues del deploy la cuenta aparece en el admin, en Comunicaciones, Ajustes,
-- Compartir grupo de prueba, y se puede sacar desde ahi como cualquier otra.

INSERT INTO `tenant_settings` (`tenant_id`, `setting_key`, `setting_value`)
SELECT u.`tenant_id`, 'share.test_group', CONCAT('[', u.`id`, ']')
FROM `users` u
WHERE u.`email` = 'review@eltemplo.org'
  AND u.`role` = 'member'
ON DUPLICATE KEY UPDATE `setting_value` = IF(
  JSON_VALID(`tenant_settings`.`setting_value`),
  IF(
    JSON_TYPE(CAST(`tenant_settings`.`setting_value` AS JSON)) = 'ARRAY',
    IF(
      JSON_CONTAINS(CAST(`tenant_settings`.`setting_value` AS JSON), CAST(u.`id` AS JSON)),
      `tenant_settings`.`setting_value`,
      CAST(JSON_ARRAY_APPEND(CAST(`tenant_settings`.`setting_value` AS JSON), '$', u.`id`) AS CHAR)
    ),
    CONCAT('[', u.`id`, ']')
  ),
  CONCAT('[', u.`id`, ']')
);
