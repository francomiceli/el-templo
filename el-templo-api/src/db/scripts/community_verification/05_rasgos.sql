-- 05_rasgos.sql: qué separa a quienes dan de quienes miran (fase 231, plan 08, bloque `traits`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica:
--   D-02, PD-09   grupo G = Dan, grupo de comparación C = Miran, de la sede y el país pedidos
--   PD-13         los ocho rasgos: recibió de un compañero, foto aprobada, recibió de un
--                 profe, app 8 días o más, aceptó el cartel, 3 compañeros habituales,
--                 mismo horario y avisos activos (cada uno, en su CTE de _personas.sql)
--   D-06, D-07    franja = asistencia (1-2, 3-4, 5-6, 7 o más) y antigüedad (menos de
--                 1 mes, 1 a 3, 3 a 12, más de 12). Entran las franjas de G con gente
--                 en C. La tasa de C es el promedio de su tasa por franja, pesado por
--                 la cantidad de G en cada una
--   PD-14         excluded = personas de G en franjas sin nadie de C. El numerador y el
--                 denominador de C son sus casos y sus personas en las franjas que entran
--   PD-15         tamaños (tam.*): los dos grupos enteros, antes de excluir franjas, en las
--                 dos quincenas. Un rasgo sin franjas comparables en alguna quincena
--                 no se devuelve
--   PD-16, D-25   pct entero y pctExact y difference con un decimal, mitad hacia arriba:
--                 se suma 1e-9 antes de cortar. La diferencia se redondea por valor
--                 absoluto y conserva el signo. Todo en DOUBLE: ninguna división entre
--                 enteros sin pasar antes por 1e0
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
base AS (
  SELECT p.per, p.user_id, p.grupo, f.fa * 10 + f.fn AS fr,
         r.received_peer, r.photo, r.received_coach, r.app_8_days,
         r.accepted, r.habitual_3, r.same_time, r.push
  FROM personas p
  JOIN franja f ON f.per = p.per AND f.user_id = p.user_id
  JOIN rasgos r ON r.per = p.per AND r.user_id = p.user_id
  WHERE p.ok = 1
    AND p.grupo IN ('gives', 'watches')
),
largo AS (
  SELECT b.per, b.grupo, b.fr, k.rasgo,
         CASE k.rasgo
           WHEN 'received_peer' THEN b.received_peer
           WHEN 'photo' THEN b.photo
           WHEN 'received_coach' THEN b.received_coach
           WHEN 'app_8_days' THEN b.app_8_days
           WHEN 'accepted' THEN b.accepted
           WHEN 'habitual_3' THEN b.habitual_3
           WHEN 'same_time' THEN b.same_time
           ELSE b.push
         END AS caso
  FROM base b
  CROSS JOIN (
    SELECT 'received_peer' AS rasgo
    UNION ALL SELECT 'photo'
    UNION ALL SELECT 'received_coach'
    UNION ALL SELECT 'app_8_days'
    UNION ALL SELECT 'accepted'
    UNION ALL SELECT 'habitual_3'
    UNION ALL SELECT 'same_time'
    UNION ALL SELECT 'push'
  ) k
),
celdas AS (
  SELECT l.rasgo, l.per, l.fr, l.grupo, COUNT(*) AS n, SUM(l.caso) AS casos
  FROM largo l
  GROUP BY l.rasgo, l.per, l.fr, l.grupo
),
tam AS (
  SELECT q.per,
         COALESCE(SUM(IF(c.grupo = 'gives', c.n, 0)), 0) AS dan,
         COALESCE(SUM(IF(c.grupo = 'watches', c.n, 0)), 0) AS miran
  FROM quincenas q
  LEFT JOIN celdas c ON c.per = q.per AND c.rasgo = 'photo'
  GROUP BY q.per
),
comp AS (
  SELECT g.rasgo, g.per,
         SUM(g.n) AS gn,
         SUM(g.casos) AS gc,
         SUM(c.n) AS cn,
         SUM(c.casos) AS cc,
         SUM(g.n * (c.casos / (c.n * 1e0))) AS cw
  FROM celdas g
  JOIN celdas c ON c.rasgo = g.rasgo AND c.per = g.per AND c.fr = g.fr AND c.grupo = 'watches'
  WHERE g.grupo = 'gives'
  GROUP BY g.rasgo, g.per
),
fila AS (
  SELECT x.rasgo, x.per, x.gn, x.gc, x.cn, x.cc,
         x.gx, x.rx,
         x.dan - x.gn AS excluidos,
         x.dan, x.miran
  FROM (
    SELECT c.rasgo, c.per, c.gn, c.gc, c.cn, c.cc,
           100e0 * c.gc / (c.gn * 1e0) AS gx,
           100e0 * c.cw / (c.gn * 1e0) AS rx,
           t.dan, t.miran
    FROM comp c
    JOIN tam t ON t.per = c.per
  ) x
),
validas AS (
  SELECT f.rasgo
  FROM fila f
  GROUP BY f.rasgo
  HAVING COUNT(*) = 2
),
salida AS (
  SELECT f.rasgo, IF(f.per = 'act', 'current', 'previous') AS periodo,
         f.gn, f.gc, f.cn, f.cc, f.gx, f.rx, f.excluidos, f.dan, f.miran,
         FLOOR(f.gx + 0.5e0 + 1e-9) AS gpct,
         FLOOR(f.gx * 10e0 + 0.5e0 + 1e-9) / 1e1 AS gpctex,
         FLOOR(f.rx + 0.5e0 + 1e-9) AS rpct,
         FLOOR(f.rx * 10e0 + 0.5e0 + 1e-9) / 1e1 AS rpctex,
         SIGN(f.gx - f.rx) * FLOOR(ABS(f.gx - f.rx) * 10e0 + 0.5e0 + 1e-9) / 1e1 AS dif
  FROM fila f
  JOIN validas v ON v.rasgo = f.rasgo
)
SELECT CONCAT('traits.', k.grupo, '.', IF(t.per = 'act', 'current', 'previous')) AS clave,
       IF(k.grupo = 'gives', t.dan, t.miran) AS valor
FROM tam t
CROSS JOIN (
  SELECT 'gives' AS grupo
  UNION ALL SELECT 'watches'
) k
UNION ALL
SELECT CONCAT(k.prefijo, s.rasgo, '.', s.periodo, k.sufijo),
       CASE k.n
         WHEN 1 THEN s.gc
         WHEN 2 THEN s.gn
         WHEN 3 THEN s.gpct
         WHEN 4 THEN s.gpctex
         WHEN 5 THEN s.cc
         WHEN 6 THEN s.cn
         WHEN 7 THEN s.rpct
         WHEN 8 THEN s.rpctex
         WHEN 9 THEN s.dif
         WHEN 10 THEN s.excluidos
         WHEN 11 THEN s.dan
         ELSE s.miran
       END
FROM salida s
CROSS JOIN (
  SELECT 1 AS n, 'traits.rows.' AS prefijo, '.group.numerator' AS sufijo
  UNION ALL SELECT 2, 'traits.rows.', '.group.denominator'
  UNION ALL SELECT 3, 'traits.rows.', '.group.pct'
  UNION ALL SELECT 4, 'traits.rows.', '.group.pctExact'
  UNION ALL SELECT 5, 'traits.rows.', '.rest.numerator'
  UNION ALL SELECT 6, 'traits.rows.', '.rest.denominator'
  UNION ALL SELECT 7, 'traits.rows.', '.rest.pct'
  UNION ALL SELECT 8, 'traits.rows.', '.rest.pctExact'
  UNION ALL SELECT 9, 'traits.rows.', '.difference'
  UNION ALL SELECT 10, 'traits.rows.', '.excluded'
  UNION ALL SELECT 11, 'tam.traits.rows.', '.group'
  UNION ALL SELECT 12, 'tam.traits.rows.', '.rest'
) k
UNION ALL
SELECT c.clave, c.valor FROM control c;
