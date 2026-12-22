-- 01_grupos.sql: grupos de Comunidad (fase 231, plan 07, bloque `groups`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común (quincenas, zonas, personas y
-- el resto) está en _personas.sql.
--
-- Definiciones que aplica:
--   D-02 y PD-09  cada alumno con al menos una asistencia en la quincena cae en un
--                 solo grupo, decidido en ese orden: dio, abrió alguna lista, abrió
--                 la app, ninguno de los tres
--   D-14, D-10    alumno es role member sin deleted_at, y la sede es la de la quincena
--   D-23, PD-24   alcance por la sede de la quincena de cada columna
--
-- Devuelve `clave` y `valor`. La clave es la ruta del número en la respuesta, con
-- los elementos de una lista por su key. Los porcentajes no se devuelven: los
-- recalcula el comparador. Termina con las filas control.
WITH
{{personas}}
,
grupos AS (
  SELECT 'gives' AS g
  UNION ALL SELECT 'watches'
  UNION ALL SELECT 'app_only'
  UNION ALL SELECT 'no_app'
)
SELECT CONCAT('groups.attended.', IF(q.per = 'act', 'current', 'previous')) AS clave,
       COUNT(p.user_id) AS valor
FROM quincenas q
LEFT JOIN personas p ON p.per = q.per AND p.ok = 1
GROUP BY q.per
UNION ALL
SELECT CONCAT('groups.items.', g.g, '.', IF(q.per = 'act', 'current', 'previous'), '.numerator'),
       COUNT(p.user_id)
FROM grupos g
CROSS JOIN quincenas q
LEFT JOIN personas p ON p.per = q.per AND p.ok = 1 AND p.grupo = g.g
GROUP BY g.g, q.per
UNION ALL
SELECT CONCAT('groups.items.', g.g, '.', IF(q.per = 'act', 'current', 'previous'), '.denominator'),
       COUNT(p.user_id)
FROM grupos g
CROSS JOIN quincenas q
LEFT JOIN personas p ON p.per = q.per AND p.ok = 1
GROUP BY g.g, q.per
UNION ALL
SELECT c.clave, c.valor FROM control c;
