-- 06_cortes.sql: cambia según sede, antigüedad, plan o teléfono (fase 231, plan 08, bloque `cuts`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica:
--   D-13, PD-25   la gente de cada corte son los alumnos con app (Dan, Miran y Con app sin
--                 comunidad) del alcance pedido. La comparación es contra el resto: los
--                 alumnos con app, en el mismo alcance, con otro valor en esa dimensión.
--                 Se muestran las filas con gente en la quincena actual. Con una sede
--                 elegida no hay dimensión de sede
--   D-06, D-13    franja = asistencia por antigüedad. En el corte por antigüedad se
--                 ajusta solo por asistencia
--   D-07, PD-14   la tasa es la de Dan. Entran las franjas del corte con gente en el
--                 resto. La tasa del resto es el promedio de su tasa por franja, pesado
--                 por la cantidad del corte en cada una. excluded = personas del corte
--                 en franjas sin nadie del resto
--   PD-15, D-12   tamaños (tam.*): el corte entero y el resto entero, antes de excluir
--                 franjas, en las dos quincenas. Con menos de 30 en alguno, o sin franjas
--                 comparables en alguna quincena, el corte es Son muy pocos: few y sin
--                 comparison en las dos quincenas (solo sus filas total, gives, watches
--                 y appOnly)
--   PD-16, D-25   pct entero y pctExact y difference con un decimal, mitad hacia arriba:
--                 se suma 1e-9 antes de cortar. La diferencia se redondea por valor
--                 absoluto y conserva el signo. Todo en DOUBLE: ninguna división entre
--                 enteros sin pasar antes por 1e0
--   D-16, D-11    plan y teléfono: plan_q y telefono de _personas.sql
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
base AS (
  SELECT p.per, p.user_id, p.grupo, p.sede, f.fa, f.fn, pq.fila AS plan, tf.valor AS tel
  FROM personas p
  JOIN franja f ON f.per = p.per AND f.user_id = p.user_id
  JOIN plan_q pq ON pq.per = p.per AND pq.user_id = p.user_id
  JOIN telefono tf ON tf.user_id = p.user_id
  WHERE p.ok = 1
    AND p.grupo IN ('gives', 'watches', 'app_only')
),
largo AS (
  SELECT b.per, b.grupo, d.dim,
         CONVERT(CASE d.dim
           WHEN 'branch' THEN CAST(b.sede AS CHAR)
           WHEN 'tenure' THEN CASE b.fn WHEN 1 THEN 'lt1m' WHEN 2 THEN '1to3m' WHEN 3 THEN '3to12m' ELSE 'gt12m' END
           WHEN 'plan' THEN b.plan
           ELSE b.tel
         END USING utf8mb4) COLLATE utf8mb4_bin AS valor,
         IF(d.dim = 'tenure', b.fa, b.fa * 10 + b.fn) AS fr
  FROM base b
  CROSS JOIN (
    SELECT 'branch' AS dim
    UNION ALL SELECT 'tenure'
    UNION ALL SELECT 'plan'
    UNION ALL SELECT 'platform'
  ) d
  WHERE d.dim <> 'branch' OR {{sede}} = 0
),
valores AS (
  SELECT l.dim, l.valor
  FROM largo l
  WHERE l.per = 'act'
  GROUP BY l.dim, l.valor
),
fila_cel AS (
  SELECT l.dim, l.valor, l.per, l.fr,
         COUNT(*) AS n,
         SUM(IF(l.grupo = 'gives', 1, 0)) AS c,
         SUM(IF(l.grupo = 'watches', 1, 0)) AS m,
         SUM(IF(l.grupo = 'app_only', 1, 0)) AS s,
         SUM(COUNT(*)) OVER (PARTITION BY l.dim, l.per, l.fr) AS dn,
         SUM(SUM(IF(l.grupo = 'gives', 1, 0))) OVER (PARTITION BY l.dim, l.per, l.fr) AS dc
  FROM largo l
  GROUP BY l.dim, l.valor, l.per, l.fr
),
agg AS (
  SELECT f.dim, f.valor, f.per,
         SUM(f.n) AS n,
         SUM(f.c) AS dan,
         SUM(f.m) AS miran,
         SUM(f.s) AS solo_app,
         SUM(IF(f.dn - f.n > 0, f.n, 0)) AS gn,
         SUM(IF(f.dn - f.n > 0, f.c, 0)) AS gc,
         SUM(IF(f.dn - f.n > 0, f.dn - f.n, 0)) AS cn,
         SUM(IF(f.dn - f.n > 0, f.dc - f.c, 0)) AS cc,
         SUM(IF(f.dn - f.n > 0, f.n * ((f.dc - f.c) / ((f.dn - f.n) * 1e0)), 0)) AS cw
  FROM fila_cel f
  GROUP BY f.dim, f.valor, f.per
),
dim_tot AS (
  SELECT a.dim, a.per, SUM(a.n) AS n
  FROM agg a
  GROUP BY a.dim, a.per
),
tamanos AS (
  SELECT v.dim, v.valor, q.per,
         COALESCE(a.n, 0) AS grupo_n,
         COALESCE(a.dan, 0) AS dan,
         COALESCE(a.miran, 0) AS miran,
         COALESCE(a.solo_app, 0) AS solo_app,
         COALESCE(dt.n, 0) - COALESCE(a.n, 0) AS resto_n,
         COALESCE(a.gn, 0) AS gn,
         COALESCE(a.gc, 0) AS gc,
         COALESCE(a.cn, 0) AS cn,
         COALESCE(a.cc, 0) AS cc,
         COALESCE(a.cw, 0) AS cw
  FROM valores v
  CROSS JOIN quincenas q
  LEFT JOIN agg a ON a.dim = v.dim AND a.valor = v.valor AND a.per = q.per
  LEFT JOIN dim_tot dt ON dt.dim = v.dim AND dt.per = q.per
),
salida AS (
  SELECT t.dim, t.valor, IF(t.per = 'act', 'current', 'previous') AS periodo,
         t.grupo_n, t.dan, t.miran, t.solo_app, t.resto_n, t.gn, t.gc, t.cn, t.cc,
         MAX(IF(t.grupo_n < 30 OR t.resto_n < 30 OR t.gn = 0, 1, 0))
           OVER (PARTITION BY t.dim, t.valor) AS poco,
         100e0 * t.gc / (NULLIF(t.gn, 0) * 1e0) AS gx,
         100e0 * t.cw / (NULLIF(t.gn, 0) * 1e0) AS rx
  FROM tamanos t
),
cuentas AS (
  SELECT s.dim, s.valor, s.periodo, s.poco, s.grupo_n, s.dan, s.miran, s.solo_app,
         s.resto_n, s.gn, s.gc, s.cn, s.cc,
         FLOOR(s.gx + 0.5e0 + 1e-9) AS gpct,
         FLOOR(s.gx * 10e0 + 0.5e0 + 1e-9) / 1e1 AS gpctex,
         FLOOR(s.rx + 0.5e0 + 1e-9) AS rpct,
         FLOOR(s.rx * 10e0 + 0.5e0 + 1e-9) / 1e1 AS rpctex,
         SIGN(s.gx - s.rx) * FLOOR(ABS(s.gx - s.rx) * 10e0 + 0.5e0 + 1e-9) / 1e1 AS dif
  FROM salida s
)
SELECT CONCAT(k.prefijo, c.dim, '.rows.', c.valor, '.', c.periodo, k.sufijo) AS clave,
       CASE k.n
         WHEN 1 THEN c.grupo_n
         WHEN 2 THEN c.dan
         WHEN 3 THEN c.grupo_n
         WHEN 4 THEN c.miran
         WHEN 5 THEN c.grupo_n
         WHEN 6 THEN c.solo_app
         WHEN 7 THEN c.grupo_n
         WHEN 8 THEN c.grupo_n
         WHEN 9 THEN c.resto_n
         WHEN 10 THEN c.gc
         WHEN 11 THEN c.gn
         WHEN 12 THEN c.gpct
         WHEN 13 THEN c.gpctex
         WHEN 14 THEN c.cc
         WHEN 15 THEN c.cn
         WHEN 16 THEN c.rpct
         WHEN 17 THEN c.rpctex
         WHEN 18 THEN c.dif
         ELSE c.grupo_n - c.gn
       END AS valor
FROM cuentas c
CROSS JOIN (
  SELECT 1 AS n, 'cuts.dimensions.' AS prefijo, '.total' AS sufijo
  UNION ALL SELECT 2, 'cuts.dimensions.', '.gives.numerator'
  UNION ALL SELECT 3, 'cuts.dimensions.', '.gives.denominator'
  UNION ALL SELECT 4, 'cuts.dimensions.', '.watches.numerator'
  UNION ALL SELECT 5, 'cuts.dimensions.', '.watches.denominator'
  UNION ALL SELECT 6, 'cuts.dimensions.', '.appOnly.numerator'
  UNION ALL SELECT 7, 'cuts.dimensions.', '.appOnly.denominator'
  UNION ALL SELECT 8, 'tam.cuts.dimensions.', '.group'
  UNION ALL SELECT 9, 'tam.cuts.dimensions.', '.rest'
  UNION ALL SELECT 10, 'cuts.dimensions.', '.comparison.group.numerator'
  UNION ALL SELECT 11, 'cuts.dimensions.', '.comparison.group.denominator'
  UNION ALL SELECT 12, 'cuts.dimensions.', '.comparison.group.pct'
  UNION ALL SELECT 13, 'cuts.dimensions.', '.comparison.group.pctExact'
  UNION ALL SELECT 14, 'cuts.dimensions.', '.comparison.rest.numerator'
  UNION ALL SELECT 15, 'cuts.dimensions.', '.comparison.rest.denominator'
  UNION ALL SELECT 16, 'cuts.dimensions.', '.comparison.rest.pct'
  UNION ALL SELECT 17, 'cuts.dimensions.', '.comparison.rest.pctExact'
  UNION ALL SELECT 18, 'cuts.dimensions.', '.comparison.difference'
  UNION ALL SELECT 19, 'cuts.dimensions.', '.comparison.excluded'
) k
WHERE k.n <= 9 OR c.poco = 0
UNION ALL
SELECT c.clave, c.valor FROM control c;
