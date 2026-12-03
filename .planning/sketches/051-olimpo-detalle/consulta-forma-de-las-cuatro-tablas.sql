-- SOLO LECTURA. Forma real de las CUATRO tablas del Olimpo (sumada y recibida, por semana y por mes),
-- por sede y para todas las sedes de cada país. Extiende la consulta del sketch 048
-- (048-portada-de-agora/consulta-forma-del-aura-del-mes.sql) y replica el cálculo de la API:
-- olimpo-totals.ts + los dos filtros de olimpo-tables.ts (weekFilter y receivedFilter) + olimpoMemberRows.
--
-- Qué responde, por país, período, tabla y sede:
--   personas_con_aura ............ cuánta gente figura
--   p1, p2, p3, p10 .............. el Aura de las filas 1, 2, 3 y 10
--   comparten_el_1 / _2 / _3 ..... cuántos empatan en cada uno de los puestos 1 a 3 (0 = ese puesto no existe)
--   personas_en_puestos_1_a_3 .... cuánta gente hay que meter en un podio de 3 lugares
--   podio ........................ cómo lo dibujaría el sketch 051: 'tres de a uno', 'grupo en el N.º' o 'faltan lugares'
--   porcentaje_de_la_sumada ...... en las tablas de recibida: qué parte de la gente de la sumada aparece (qué tan vacía queda)
--
-- Cambiar SOLO el bloque "win": cada renglón es un período de un país, con su inicio y su fin en UTC.
-- Ejemplo cargado (hoy = miércoles 2 de diciembre de 2026, con Buenos Aires = UTC-3, Madrid = UTC+1 en invierno):
--   semana cerrada del 23 al 29 de noviembre, semana en curso (desde el lunes 30),
--   noviembre entero y diciembre en curso.
-- La semana en curso, corrida un lunes al mediodía, muestra el caso "todos empatan".
SET @t = 1 /* tenant_id del gimnasio El Templo */;

WITH
win AS (
  SELECT 'AR' AS country, 'week' AS kind, '1 semana cerrada (23 al 29 nov)' AS periodo,
         TIMESTAMP('2026-11-23 03:00:00') AS from_ts, TIMESTAMP('2026-11-30 03:00:00') AS to_ts,
         DATE('2026-12-02') AS today_local
  UNION ALL SELECT 'AR', 'week',  '2 semana en curso (desde el 30 nov)',
         TIMESTAMP('2026-11-30 03:00:00'), TIMESTAMP('2026-12-07 03:00:00'), DATE('2026-12-02')
  UNION ALL SELECT 'AR', 'month', '3 noviembre',
         TIMESTAMP('2026-11-01 03:00:00'), TIMESTAMP('2026-12-01 03:00:00'), DATE('2026-12-02')
  UNION ALL SELECT 'AR', 'month', '4 diciembre en curso',
         TIMESTAMP('2026-12-01 03:00:00'), TIMESTAMP('2027-01-01 03:00:00'), DATE('2026-12-02')
  UNION ALL SELECT 'ES', 'week',  '1 semana cerrada (23 al 29 nov)',
         TIMESTAMP('2026-11-22 23:00:00'), TIMESTAMP('2026-11-29 23:00:00'), DATE('2026-12-02')
  UNION ALL SELECT 'ES', 'week',  '2 semana en curso (desde el 30 nov)',
         TIMESTAMP('2026-11-29 23:00:00'), TIMESTAMP('2026-12-06 23:00:00'), DATE('2026-12-02')
  UNION ALL SELECT 'ES', 'month', '3 noviembre',
         TIMESTAMP('2026-10-31 23:00:00'), TIMESTAMP('2026-11-30 23:00:00'), DATE('2026-12-02')
  UNION ALL SELECT 'ES', 'month', '4 diciembre en curso',
         TIMESTAMP('2026-11-30 23:00:00'), TIMESTAMP('2026-12-31 23:00:00'), DATE('2026-12-02')
),
-- Las dos medidas. "sumada" es el filtro de la tabla de hoy (weekFilter) y "recibida" el de la recibida (receivedFilter).
medida AS (
  SELECT 'sumada' AS medida UNION ALL SELECT 'recibida'
),
cutoff AS (
  SELECT STR_TO_DATE(
           (SELECT setting_value FROM tenant_settings
             WHERE tenant_id = @t AND setting_key = 'community.consent_cutoff' LIMIT 1),
           '%Y-%m-%d') AS d
),
tot AS (
  SELECT w.country, w.kind, w.periodo, m.medida, tx.user_id, u.branch_id,
         SUM(tx.amount) AS aura, MAX(tx.created_at) AS last_at, MAX(tx.id) AS last_id
  FROM aura_transactions tx
  JOIN users u         ON u.id = tx.user_id AND u.tenant_id = @t
  LEFT JOIN branches b ON b.id = u.branch_id AND b.tenant_id = @t
  JOIN win w           ON w.country = COALESCE(b.country, 'AR')
  CROSS JOIN medida m
  LEFT JOIN member_profiles mp ON mp.user_id = u.id AND mp.tenant_id = @t
  CROSS JOIN cutoff c
  WHERE tx.tenant_id = @t
    AND tx.created_at >= w.from_ts AND tx.created_at < w.to_ts
    AND (
      ( m.medida = 'sumada'
        AND ( tx.source_type IN ('attendance','training_completion','goal_plan_completion',
                                 'extra_block','stretch','encuentro','social','program_week_completion')
              OR (tx.source_type = 'manual_adjustment' AND tx.reference_type <=> 'attendance_reversal') ) )
      OR
      ( m.medida = 'recibida'
        AND tx.source_type = 'social' AND tx.reference_type IN ('aura_gift','aura_gift_void') )
    )
    AND u.role = 'member' AND u.deleted_at IS NULL
    AND TRIM(COALESCE(u.first_name, '')) <> ''
    AND EXISTS (SELECT 1 FROM subscriptions s
                WHERE s.user_id = u.id AND s.tenant_id = @t
                  AND s.subscription_status IN ('active','paused')
                  AND s.start_date <= CURDATE() AND (s.end_date IS NULL OR s.end_date >= CURDATE())
                  AND s.plan_id NOT IN (SELECT id FROM subscription_plans WHERE is_trial = 1))
    AND (u.date_of_birth IS NULL OR DATE_ADD(u.date_of_birth, INTERVAL 18 YEAR) <= w.today_local)
    AND COALESCE(mp.community_general, 1) = 1
    AND NOT (mp.community_consent IS NULL AND COALESCE(mp.community_prior_shown, 0) = 0
             AND c.d IS NOT NULL AND w.today_local >= c.d)
    AND COALESCE(mp.community_olimpo, CASE WHEN COALESCE(b.country, 'AR') = 'AR' THEN 1 ELSE 0 END) = 1
  GROUP BY w.country, w.kind, w.periodo, m.medida, tx.user_id, u.branch_id
  HAVING SUM(tx.amount) > 0
),
scoped AS (
  SELECT country, kind, periodo, medida, CAST(NULL AS SIGNED) AS branch_id, user_id, aura, last_at, last_id FROM tot
  UNION ALL
  SELECT country, kind, periodo, medida, branch_id, user_id, aura, last_at, last_id FROM tot
),
ranked AS (
  SELECT country, kind, periodo, medida, branch_id, aura,
         ROW_NUMBER() OVER (PARTITION BY country, periodo, medida, branch_id
                            ORDER BY aura DESC, last_at ASC, last_id ASC, user_id ASC) AS pos,
         RANK() OVER (PARTITION BY country, periodo, medida, branch_id ORDER BY aura DESC) AS puesto
  FROM scoped
),
forma AS (
  SELECT r.country, r.kind, r.periodo, r.medida, r.branch_id,
         COUNT(*)                      AS personas_con_aura,
         MAX(IF(pos = 1,  aura, NULL)) AS p1,
         MAX(IF(pos = 2,  aura, NULL)) AS p2,
         MAX(IF(pos = 3,  aura, NULL)) AS p3,
         MAX(IF(pos = 10, aura, NULL)) AS p10,
         SUM(puesto = 1)               AS comparten_el_1,
         SUM(puesto = 2)               AS comparten_el_2,
         SUM(puesto = 3)               AS comparten_el_3,
         SUM(puesto <= 3)              AS personas_en_puestos_1_a_3
  FROM ranked r
  GROUP BY r.country, r.kind, r.periodo, r.medida, r.branch_id
)
SELECT f.country                           AS pais,
       f.periodo,
       CONCAT(f.medida, ' · ', IF(f.kind = 'week', 'semana', 'mes')) AS tabla,
       COALESCE(b.name, 'Todas las sedes') AS sede,
       f.personas_con_aura,
       f.p1, f.p2, f.p3, f.p10,
       f.comparten_el_1, f.comparten_el_2, f.comparten_el_3,
       f.personas_en_puestos_1_a_3,
       CASE
         WHEN f.comparten_el_1 > 3                                    THEN 'grupo en el 1.º'
         WHEN f.comparten_el_1 + f.comparten_el_2 > 3                 THEN 'grupo en el 2.º'
         WHEN f.personas_en_puestos_1_a_3 > 3                         THEN 'grupo en el 3.º'
         WHEN f.personas_en_puestos_1_a_3 = 3                         THEN 'tres de a uno'
         ELSE 'faltan lugares'
       END                                 AS podio,
       IF(f.medida = 'recibida',
          ROUND(100 * f.personas_con_aura / NULLIF(s.personas_con_aura, 0)), NULL) AS porcentaje_de_la_sumada
FROM forma f
LEFT JOIN forma s    ON s.country = f.country AND s.periodo = f.periodo
                    AND s.branch_id <=> f.branch_id AND s.medida = 'sumada'
LEFT JOIN branches b ON b.id = f.branch_id AND b.tenant_id = @t
ORDER BY f.country, f.periodo, f.medida DESC, (f.branch_id IS NOT NULL), b.name;
-- Ojo: una sede o una tabla SIN nadie no aparece en el resultado (no hay renglón). Si falta el renglón
-- "recibida · semana" de una sede, esa tabla está vacía en esa sede.
