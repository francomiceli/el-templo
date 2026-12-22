-- 04_vuelta.sql: qué función hace volver (fase 231, plan 07, bloque `comeback`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica (D-19 y PD-19):
--   current y previous  de quienes asistieron las dos semanas de la quincena y usaron
--                       la función la primera semana, cuántos la volvieron a usar la
--                       segunda. La semana 1 va de lunes a domingo, la 2 es el resto
--   dropped             de quienes la usaron en la quincena anterior y asistieron las
--                       dos semanas de la actual, cuántos no la usaron en ninguna
--                       de las dos
--   list                abrió la lista de una clase: alguna de las dos aperturas de
--                       la fila cae en el período, por el día de la zona de la sede (PD-07)
--   gift                regaló Aura: regalo vigente de alumno, por la fecha de la clase
--   alcance             cada columna filtra por la sede de su quincena y dropped por
--                       la de la actual
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
funciones AS (
  SELECT 'list' AS fn
  UNION ALL SELECT 'gift'
),
semanas AS (
  SELECT q.per, 1 AS sem, q.inicio AS desde, DATE_ADD(q.inicio, INTERVAL 6 DAY) AS hasta
  FROM quincenas q
  UNION ALL
  SELECT q.per, 2, DATE_ADD(q.inicio, INTERVAL 7 DAY), q.fin
  FROM quincenas q
),
uso AS (
  SELECT d.user_id, 'list' AS fn, d.dia AS fecha FROM dias_lista d
  UNION ALL
  SELECT g.user_id, 'gift', g.fecha FROM dados g
),
uso_sem AS (
  SELECT DISTINCT u.user_id, u.fn, s.per, s.sem
  FROM uso u
  JOIN semanas s ON u.fecha BETWEEN s.desde AND s.hasta
),
uso_q AS (
  SELECT DISTINCT u.user_id, u.fn, q.per
  FROM uso u
  JOIN quincenas q ON u.fecha BETWEEN q.inicio AND q.fin
),
asist_sem AS (
  SELECT DISTINCT a.user_id, s.per, s.sem
  FROM asist a
  JOIN semanas s ON a.per = s.per AND a.fecha BETWEEN s.desde AND s.hasta
),
ambas AS (
  SELECT x.user_id, x.per
  FROM asist_sem x
  GROUP BY x.user_id, x.per
  HAVING COUNT(*) = 2
),
vuelve AS (
  SELECT f.fn, p.per, p.user_id,
         EXISTS (SELECT 1 FROM uso_sem u
                 WHERE u.user_id = p.user_id AND u.fn = f.fn AND u.per = p.per AND u.sem = 1) AS en1,
         EXISTS (SELECT 1 FROM uso_sem u
                 WHERE u.user_id = p.user_id AND u.fn = f.fn AND u.per = p.per AND u.sem = 2) AS en2
  FROM funciones f
  JOIN personas p ON p.ok = 1
  JOIN ambas a ON a.user_id = p.user_id AND a.per = p.per
),
cayo AS (
  SELECT f.fn, p.user_id,
         EXISTS (SELECT 1 FROM uso_q u
                 WHERE u.user_id = p.user_id AND u.fn = f.fn AND u.per = 'ant') AS uso_ant,
         EXISTS (SELECT 1 FROM uso_q u
                 WHERE u.user_id = p.user_id AND u.fn = f.fn AND u.per = 'act') AS uso_act
  FROM funciones f
  JOIN personas p ON p.per = 'act' AND p.ok = 1
  JOIN ambas a ON a.user_id = p.user_id AND a.per = 'act'
)
SELECT CONCAT('comeback.rows.', f.fn, '.', IF(q.per = 'act', 'current', 'previous'), '.numerator') AS clave,
       COALESCE(SUM(IF(v.en1 = 1 AND v.en2 = 1, 1, 0)), 0) AS valor
FROM funciones f
CROSS JOIN quincenas q
LEFT JOIN vuelve v ON v.fn = f.fn AND v.per = q.per
GROUP BY f.fn, q.per
UNION ALL
SELECT CONCAT('comeback.rows.', f.fn, '.', IF(q.per = 'act', 'current', 'previous'), '.denominator'),
       COALESCE(SUM(IF(v.en1 = 1, 1, 0)), 0)
FROM funciones f
CROSS JOIN quincenas q
LEFT JOIN vuelve v ON v.fn = f.fn AND v.per = q.per
GROUP BY f.fn, q.per
UNION ALL
SELECT CONCAT('comeback.rows.', f.fn, '.dropped.numerator'),
       COALESCE(SUM(IF(c.uso_ant = 1 AND c.uso_act = 0, 1, 0)), 0)
FROM funciones f
LEFT JOIN cayo c ON c.fn = f.fn
GROUP BY f.fn
UNION ALL
SELECT CONCAT('comeback.rows.', f.fn, '.dropped.denominator'),
       COALESCE(SUM(IF(c.uso_ant = 1, 1, 0)), 0)
FROM funciones f
LEFT JOIN cayo c ON c.fn = f.fn
GROUP BY f.fn
UNION ALL
SELECT c.clave, c.valor FROM control c;
