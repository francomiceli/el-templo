-- 07_embudo_aura.sql: dónde se pierde la gente al regalar Aura (fase 231, plan 08, bloque `giftFunnel`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica (B-5, PD-20, D-21, D-15, D-17):
--   por asistencia  cada fila de attendance de un alumno, en el alcance de la sede de
--                   ESA asistencia (no la sede de la persona)
--   tiene la app    la primera señal de app de la persona (ingreso, apertura de lista o
--                   regalo dado, SIN límite hacia atrás: es la única parte que mira más
--                   allá de las dos quincenas) cae en el día siguiente al cierre de la
--                   quincena o antes. No es el grupo "Con app" de PD-09
--   abrió la app    hay un día de app (PD-08) el día de la clase o el siguiente
--   regaló          hay un regalo vigente de alumno cuyo giver_attendance_id es la asistencia
--   cada paso exige los anteriores. La hoja de regalar no se mide: no tiene fila
--   cómo se tomó    qr, manual y wellhub (wellhub más wellhub_manual, D-17). `all` los suma
--   lost            resta contra el paso medido anterior: asistió a tiene la app, tiene la
--                   app a abrió la app y abrió la app a regaló
--   previousGave    de la quincena anterior: regalaron sobre los que abrieron la app
--   worst           lo recalcula el comparador
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
att AS (
  SELECT a.att_id, a.user_id, a.per, a.fecha,
         CASE
           WHEN a.source = 'qr' THEN 'qr'
           WHEN a.source = 'manual' THEN 'manual'
           ELSE 'wellhub'
         END AS via
  FROM asist a
  JOIN branches b ON b.id = a.branch_id AND b.tenant_id = 1
  WHERE ({{sede}} = 0 AND b.country = '{{pais}}')
     OR ({{sede}} <> 0 AND b.id = {{sede}})
),
abrio AS (
  SELECT t.att_id
  FROM att t
  JOIN dias_app d ON d.user_id = t.user_id
                 AND d.dia BETWEEN t.fecha AND DATE_ADD(t.fecha, INTERVAL 1 DAY)
  GROUP BY t.att_id
),
regalo AS (
  SELECT t.att_id
  FROM att t
  JOIN aura_gifts g ON g.giver_attendance_id = t.att_id
  WHERE g.tenant_id = 1
    AND g.giver_kind = 'alumno'
    AND g.aura_gift_status = 'vigente'
  GROUP BY t.att_id
),
pasos AS (
  SELECT t.per, t.via,
         IF(pd.dia IS NOT NULL AND pd.dia <= DATE_ADD(q.fin, INTERVAL 1 DAY), 1, 0) AS tiene,
         IF(ab.att_id IS NOT NULL, 1, 0) AS abre,
         IF(rg.att_id IS NOT NULL, 1, 0) AS dio
  FROM att t
  JOIN quincenas q ON q.per = t.per
  LEFT JOIN primer_dia pd ON pd.user_id = t.user_id
  LEFT JOIN abrio ab ON ab.att_id = t.att_id
  LEFT JOIN regalo rg ON rg.att_id = t.att_id
),
cuenta AS (
  SELECT s.per, s.via,
         COUNT(*) AS a1,
         SUM(s.tiene) AS a2,
         SUM(s.tiene * s.abre) AS a3,
         SUM(s.tiene * s.abre * s.dio) AS a4
  FROM pasos s
  GROUP BY s.per, s.via WITH ROLLUP
),
segmentos AS (
  SELECT 'qr' AS seg, 'act' AS per, 'qr' AS via
  UNION ALL SELECT 'manual', 'act', 'manual'
  UNION ALL SELECT 'wellhub', 'act', 'wellhub'
  UNION ALL SELECT 'all', 'act', NULL
  UNION ALL SELECT 'prev', 'ant', NULL
),
valores AS (
  SELECT g.seg,
         COALESCE(c.a1, 0) AS a1,
         COALESCE(c.a2, 0) AS a2,
         COALESCE(c.a3, 0) AS a3,
         COALESCE(c.a4, 0) AS a4
  FROM segmentos g
  LEFT JOIN cuenta c ON c.per = g.per AND c.via <=> g.via
)
SELECT CASE k.fila
         WHEN 'seg' THEN CONCAT('giftFunnel.steps.', k.paso, '.', v.seg, k.sufijo)
         WHEN 'all' THEN CONCAT('giftFunnel.steps.', k.paso, k.sufijo)
         ELSE CONCAT('giftFunnel.previousGave', k.sufijo)
       END AS clave,
       CASE k.n
         WHEN 1 THEN v.a1
         WHEN 2 THEN v.a2
         WHEN 3 THEN v.a2
         WHEN 4 THEN v.a1
         WHEN 5 THEN v.a3
         WHEN 6 THEN v.a3
         WHEN 7 THEN v.a2
         WHEN 8 THEN v.a4
         WHEN 9 THEN v.a4
         WHEN 10 THEN v.a3
         WHEN 11 THEN v.a1 - v.a2
         WHEN 12 THEN v.a2 - v.a3
         WHEN 13 THEN v.a3 - v.a4
         WHEN 14 THEN v.a4
         ELSE v.a3
       END AS valor
FROM valores v
CROSS JOIN (
  SELECT 1 AS n, 'seg' AS fila, 'attended' AS paso, '.count' AS sufijo
  UNION ALL SELECT 2, 'seg', 'has_app', '.count'
  UNION ALL SELECT 3, 'seg', 'has_app', '.ratio.numerator'
  UNION ALL SELECT 4, 'seg', 'has_app', '.ratio.denominator'
  UNION ALL SELECT 5, 'seg', 'opened_app', '.count'
  UNION ALL SELECT 6, 'seg', 'opened_app', '.ratio.numerator'
  UNION ALL SELECT 7, 'seg', 'opened_app', '.ratio.denominator'
  UNION ALL SELECT 8, 'seg', 'gave', '.count'
  UNION ALL SELECT 9, 'seg', 'gave', '.ratio.numerator'
  UNION ALL SELECT 10, 'seg', 'gave', '.ratio.denominator'
  UNION ALL SELECT 11, 'all', 'has_app', '.lost'
  UNION ALL SELECT 12, 'all', 'opened_app', '.lost'
  UNION ALL SELECT 13, 'all', 'gave', '.lost'
  UNION ALL SELECT 14, 'prev', 'gave', '.numerator'
  UNION ALL SELECT 15, 'prev', 'gave', '.denominator'
) k
WHERE (k.fila = 'seg' AND v.seg <> 'prev')
   OR (k.fila = 'all' AND v.seg = 'all')
   OR (k.fila = 'prev' AND v.seg = 'prev')
UNION ALL
SELECT c.clave, c.valor FROM control c;
