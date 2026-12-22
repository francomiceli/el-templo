-- 09_compartir.sql: dónde se pierde la gente al compartir (fase 231, plan 08, bloque `shareFunnel`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica (B-5, D-22, PD-22, PD-24):
--   personas        se cuentan personas distintas, no piezas
--   un paso cuenta  si la primera fecha de ese paso (visto, abierto o compartido), en
--                   alguna pieza del tipo de la persona, cae en la quincena actual. La
--                   fecha es el día de la zona de la sede de ficha (PD-03)
--   cada paso exige el paso medido anterior
--   se miden        week: visto, abierto y compartido. year: visto y compartido.
--                   achievement, month e invite: abierto y compartido. El resto no tiene
--                   fila (sin medir)
--   alcance         alumnos con el `ok` de `alcance`: la sede de la quincena o, si no
--                   asistieron, la de su ficha (PD-24)
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
gente AS (
  SELECT al.user_id, al.zona
  FROM alumnos al
  JOIN alcance ac ON ac.user_id = al.user_id
  WHERE ac.ok = 1
),
eventos AS (
  SELECT sp.user_id, sp.piece_kind AS tipo, 'saw' AS paso, sp.first_presented_at AS t
  FROM share_pieces sp
  WHERE sp.tenant_id = 1
    AND sp.first_presented_at IS NOT NULL
  UNION ALL
  SELECT sp.user_id, sp.piece_kind, 'opened', sp.first_opened_at
  FROM share_pieces sp
  WHERE sp.tenant_id = 1
    AND sp.first_opened_at IS NOT NULL
  UNION ALL
  SELECT sp.user_id, sp.piece_kind, 'shared', sp.first_shared_at
  FROM share_pieces sp
  WHERE sp.tenant_id = 1
    AND sp.first_shared_at IS NOT NULL
),
en_quincena AS (
  SELECT e.user_id, e.tipo, e.paso
  FROM eventos e
  JOIN quincenas q ON q.per = 'act'
  JOIN gente g ON g.user_id = e.user_id
  JOIN zonas z ON z.nombre = g.zona
              AND e.t >= z.desde_utc
              AND e.t < z.hasta_utc
  WHERE e.t >= DATE_SUB(q.inicio, INTERVAL 2 DAY)
    AND e.t < DATE_ADD(q.fin, INTERVAL 3 DAY)
    AND DATE(DATE_ADD(e.t, INTERVAL z.horas HOUR)) BETWEEN q.inicio AND q.fin
  GROUP BY e.user_id, e.tipo, e.paso
),
personas_tipo AS (
  SELECT x.tipo, x.user_id,
         MAX(IF(x.paso = 'saw', 1, 0)) AS visto,
         MAX(IF(x.paso = 'opened', 1, 0)) AS abierto,
         MAX(IF(x.paso = 'shared', 1, 0)) AS compartido
  FROM en_quincena x
  GROUP BY x.tipo, x.user_id
),
tipos AS (
  SELECT 'week' AS tipo
  UNION ALL SELECT 'year'
  UNION ALL SELECT 'achievement'
  UNION ALL SELECT 'month'
  UNION ALL SELECT 'invite'
),
cuenta AS (
  SELECT t.tipo,
         COALESCE(SUM(p.visto), 0) AS n_visto,
         COALESCE(SUM(p.visto * p.abierto), 0) AS n_visto_abierto,
         COALESCE(SUM(p.visto * p.abierto * p.compartido), 0) AS n_semana,
         COALESCE(SUM(p.visto * p.compartido), 0) AS n_visto_compartido,
         COALESCE(SUM(p.abierto), 0) AS n_abierto,
         COALESCE(SUM(p.abierto * p.compartido), 0) AS n_abierto_compartido
  FROM tipos t
  LEFT JOIN personas_tipo p ON p.tipo = t.tipo
  GROUP BY t.tipo
)
SELECT 'shareFunnel.rows.week.steps.saw.value.count' AS clave, c.n_visto AS valor FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.week.steps.opened.value.count', c.n_visto_abierto FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.week.steps.opened.value.ratio.numerator', c.n_visto_abierto FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.week.steps.opened.value.ratio.denominator', c.n_visto FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.week.steps.shared.value.count', c.n_semana FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.week.steps.shared.value.ratio.numerator', c.n_semana FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.week.steps.shared.value.ratio.denominator', c.n_visto_abierto FROM cuenta c WHERE c.tipo = 'week'
UNION ALL
SELECT 'shareFunnel.rows.year.steps.saw.value.count', c.n_visto FROM cuenta c WHERE c.tipo = 'year'
UNION ALL
SELECT 'shareFunnel.rows.year.steps.shared.value.count', c.n_visto_compartido FROM cuenta c WHERE c.tipo = 'year'
UNION ALL
SELECT 'shareFunnel.rows.year.steps.shared.value.ratio.numerator', c.n_visto_compartido FROM cuenta c WHERE c.tipo = 'year'
UNION ALL
SELECT 'shareFunnel.rows.year.steps.shared.value.ratio.denominator', c.n_visto FROM cuenta c WHERE c.tipo = 'year'
UNION ALL
SELECT CONCAT('shareFunnel.rows.', c.tipo, '.steps.opened.value.count'), c.n_abierto
FROM cuenta c WHERE c.tipo IN ('achievement', 'month', 'invite')
UNION ALL
SELECT CONCAT('shareFunnel.rows.', c.tipo, '.steps.shared.value.count'), c.n_abierto_compartido
FROM cuenta c WHERE c.tipo IN ('achievement', 'month', 'invite')
UNION ALL
SELECT CONCAT('shareFunnel.rows.', c.tipo, '.steps.shared.value.ratio.numerator'), c.n_abierto_compartido
FROM cuenta c WHERE c.tipo IN ('achievement', 'month', 'invite')
UNION ALL
SELECT CONCAT('shareFunnel.rows.', c.tipo, '.steps.shared.value.ratio.denominator'), c.n_abierto
FROM cuenta c WHERE c.tipo IN ('achievement', 'month', 'invite')
UNION ALL
SELECT c.clave, c.valor FROM control c;
