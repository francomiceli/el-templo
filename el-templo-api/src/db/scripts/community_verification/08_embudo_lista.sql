-- 08_embudo_lista.sql: dónde se pierde la gente al mirar la lista de la clase (fase 231, plan 08, bloque `listFunnel`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica (B-5, PD-21, D-21, D-15):
--   por asistencia  cada fila de attendance de un alumno, en el alcance de la sede de
--                   ESA asistencia (no la sede de la persona)
--   tiene la app    igual que en el embudo de Aura (D-21): primera señal de app SIN
--                   límite hacia atrás, el día siguiente al cierre de la quincena o antes
--   abrió la app    hay un día de app (PD-08) el día de la clase o el anterior
--   abrió la lista  existe su fila de community_list_opens para ese horario y esa fecha de
--                   clase, sin importar cuándo la abrió
--   cada paso exige los anteriores
--   lost            solo de la quincena actual, resta contra el paso anterior
--   worst           lo recalcula el comparador
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
att AS (
  SELECT a.att_id, a.user_id, a.schedule_id, a.per, a.fecha
  FROM asist a
  JOIN branches b ON b.id = a.branch_id AND b.tenant_id = 1
  WHERE ({{sede}} = 0 AND b.country = '{{pais}}')
     OR ({{sede}} <> 0 AND b.id = {{sede}})
),
abrio AS (
  SELECT t.att_id
  FROM att t
  JOIN dias_app d ON d.user_id = t.user_id
                 AND d.dia BETWEEN DATE_SUB(t.fecha, INTERVAL 1 DAY) AND t.fecha
  GROUP BY t.att_id
),
lista AS (
  SELECT t.att_id
  FROM att t
  JOIN community_list_opens o ON o.user_id = t.user_id
                             AND o.schedule_id = t.schedule_id
                             AND o.session_date = t.fecha
  WHERE o.tenant_id = 1
  GROUP BY t.att_id
),
pasos AS (
  SELECT t.per,
         IF(pd.dia IS NOT NULL AND pd.dia <= DATE_ADD(q.fin, INTERVAL 1 DAY), 1, 0) AS tiene,
         IF(ab.att_id IS NOT NULL, 1, 0) AS abre,
         IF(li.att_id IS NOT NULL, 1, 0) AS vio
  FROM att t
  JOIN quincenas q ON q.per = t.per
  LEFT JOIN primer_dia pd ON pd.user_id = t.user_id
  LEFT JOIN abrio ab ON ab.att_id = t.att_id
  LEFT JOIN lista li ON li.att_id = t.att_id
),
cuenta AS (
  SELECT q.per,
         COUNT(s.tiene) AS a1,
         COALESCE(SUM(s.tiene), 0) AS a2,
         COALESCE(SUM(s.tiene * s.abre), 0) AS a3,
         COALESCE(SUM(s.tiene * s.abre * s.vio), 0) AS a4
  FROM quincenas q
  LEFT JOIN pasos s ON s.per = q.per
  GROUP BY q.per
),
periodos AS (
  SELECT c.per, IF(c.per = 'act', 'current', 'previous') AS periodo, c.a1, c.a2, c.a3, c.a4
  FROM cuenta c
)
SELECT CONCAT('listFunnel.steps.attended.', p.periodo, '.count') AS clave, p.a1 AS valor FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.has_app.', p.periodo, '.count'), p.a2 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.has_app.', p.periodo, '.ratio.numerator'), p.a2 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.has_app.', p.periodo, '.ratio.denominator'), p.a1 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.opened_app.', p.periodo, '.count'), p.a3 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.opened_app.', p.periodo, '.ratio.numerator'), p.a3 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.opened_app.', p.periodo, '.ratio.denominator'), p.a2 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.opened_list.', p.periodo, '.count'), p.a4 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.opened_list.', p.periodo, '.ratio.numerator'), p.a4 FROM periodos p
UNION ALL
SELECT CONCAT('listFunnel.steps.opened_list.', p.periodo, '.ratio.denominator'), p.a3 FROM periodos p
UNION ALL
SELECT 'listFunnel.steps.has_app.lost', p.a1 - p.a2 FROM periodos p WHERE p.per = 'act'
UNION ALL
SELECT 'listFunnel.steps.opened_app.lost', p.a2 - p.a3 FROM periodos p WHERE p.per = 'act'
UNION ALL
SELECT 'listFunnel.steps.opened_list.lost', p.a3 - p.a4 FROM periodos p WHERE p.per = 'act'
UNION ALL
SELECT c.clave, c.valor FROM control c;
