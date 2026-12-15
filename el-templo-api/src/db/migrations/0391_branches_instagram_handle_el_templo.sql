-- Migration 0391: cuentas de Instagram de las sedes de El Templo (tenant 1)
-- Pedido de Franco (2026-12-15, sketch 062): la pantalla de compartir muestra
-- la franja Etiqueta o menciona a la cuenta de la sede del alumno. La columna
-- branches.instagram_handle (0384) nacio vacia y nadie la cargo, asi que la
-- franja no aparecia en ninguna sede.
--
-- Regla: las sedes de Argentina (incluida la virtual Templo Online) llevan
-- eltemplomdp y las de Espana eltemplobcn. Sin arroba, como guarda el admin.
-- Solo completa las sedes SIN cuenta: si el staff ya cargo una desde el admin,
-- no se pisa. Idempotente.
--
-- Fuera de las bases de test (eltemplo_test y eltemplo_test_N): ahi las sedes
-- del tenant 1 salen de migraciones viejas y los tests esperan la columna vacia
-- hasta que ellos mismos la cargan.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad (staging y prod comparten servidor MySQL).
-- Un comentario SQL NUNCA debe contener el separador de statements.

UPDATE `branches` SET `instagram_handle` = 'eltemplomdp'
  WHERE `tenant_id` = 1 AND `country` = 'AR'
    AND (`instagram_handle` IS NULL OR `instagram_handle` = '')
    AND DATABASE() NOT LIKE 'eltemplo\_test%';

UPDATE `branches` SET `instagram_handle` = 'eltemplobcn'
  WHERE `tenant_id` = 1 AND `country` = 'ES'
    AND (`instagram_handle` IS NULL OR `instagram_handle` = '')
    AND DATABASE() NOT LIKE 'eltemplo\_test%';
