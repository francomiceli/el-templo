-- 02_movimiento.sql: movimiento entre quincenas (fase 231, plan 07, bloque `movement`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica:
--   B-2, PD-18  personas que asistieron en las dos quincenas, con el grupo de cada
--               una. Con una sede elegida, manda la sede de la quincena actual
--   fila        el grupo de la quincena anterior, celda: el grupo de la actual
--   moved       cuántos cambiaron de grupo, sobre cuántos están en las dos
--
-- Devuelve `clave` y `valor`. Los porcentajes no se devuelven: los recalcula el
-- comparador. Termina con las filas control.
WITH
{{personas}}
,
grupos AS (
  SELECT 'gives' AS g
  UNION ALL SELECT 'watches'
  UNION ALL SELECT 'app_only'
  UNION ALL SELECT 'no_app'
),
par AS (
  SELECT c.user_id, a.grupo AS antes, c.grupo AS ahora
  FROM personas c
  JOIN personas a ON a.user_id = c.user_id AND a.per = 'ant'
  WHERE c.per = 'act' AND c.ok = 1
)
SELECT 'movement.moved.numerator' AS clave,
       COALESCE(SUM(IF(p.antes <> p.ahora, 1, 0)), 0) AS valor
FROM par p
UNION ALL
SELECT 'movement.moved.denominator', COUNT(*) FROM par
UNION ALL
SELECT CONCAT('movement.rows.', a.g, '.total'), COUNT(p.user_id)
FROM grupos a
LEFT JOIN par p ON p.antes = a.g
GROUP BY a.g
UNION ALL
SELECT CONCAT('movement.rows.', a.g, '.cells.', b.g, '.count'), COUNT(p.user_id)
FROM grupos a
CROSS JOIN grupos b
LEFT JOIN par p ON p.antes = a.g AND p.ahora = b.g
GROUP BY a.g, b.g
UNION ALL
SELECT c.clave, c.valor FROM control c;
