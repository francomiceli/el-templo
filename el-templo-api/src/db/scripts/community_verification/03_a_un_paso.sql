-- 03_a_un_paso.sql: los que están a un paso (fase 231, plan 07, bloque `near`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica:
--   D-04   "Con app, sin comunidad" con 3 o más asistencias en la quincena, partido
--          por la respuesta al cartel de comunidad (hoy, D-18): aceptó (accepted),
--          sin respuesta (unanswered), dijo que no (declined)
--   D-05   "Mira" con 5 o más asistencias que nunca recibió Aura, de un compañero
--          ni de un profe, hasta el último día de esa quincena (watchers). Lo
--          recibido después no cuenta
--   PD-17  cada columna usa las personas, la sede y los regalos hasta el cierre de
--          su quincena
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
filas AS (
  SELECT 'accepted' AS fila
  UNION ALL SELECT 'unanswered'
  UNION ALL SELECT 'watchers'
  UNION ALL SELECT 'declined'
),
casos AS (
  SELECT p.per, p.user_id,
         CASE
           WHEN p.grupo = 'app_only' AND p.asistencias >= 3 AND p.cartel = 'acepto' THEN 'accepted'
           WHEN p.grupo = 'app_only' AND p.asistencias >= 3 AND p.cartel = 'sin_respuesta' THEN 'unanswered'
           WHEN p.grupo = 'app_only' AND p.asistencias >= 3 AND p.cartel = 'no_acepto' THEN 'declined'
           WHEN p.grupo = 'watches' AND p.asistencias >= 5 AND p.recibio = 0 THEN 'watchers'
         END AS fila
  FROM personas p
  WHERE p.ok = 1
)
SELECT CONCAT('near.rows.', f.fila, '.', IF(q.per = 'act', 'current', 'previous')) AS clave,
       COUNT(c.user_id) AS valor
FROM filas f
CROSS JOIN quincenas q
LEFT JOIN casos c ON c.per = q.per AND c.fila = f.fila
GROUP BY f.fila, q.per
UNION ALL
SELECT c.clave, c.valor FROM control c;
