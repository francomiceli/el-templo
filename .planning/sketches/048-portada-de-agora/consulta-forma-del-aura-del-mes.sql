-- SOLO LECTURA. Forma real del "Aura del mes" del Olimpo, por sede y para todas las sedes de cada país.
-- Replica el cálculo de la API (olimpo-totals.ts + olimpo-tables.ts weekFilter + olimpoMemberRows).
-- Cambiar SOLO las fechas del bloque "win": inicio y fin del mes en UTC, y la fecha de hoy en cada país.
-- Ejemplo cargado: noviembre de 2026 (Buenos Aires = UTC-3, Madrid = UTC+1 en invierno).
SET @t = 1 /* tenant_id del gimnasio El Templo */;

WITH
win AS (
  SELECT 'AR' AS country, TIMESTAMP('2026-11-01 03:00:00') AS from_ts,
         TIMESTAMP('2026-12-01 03:00:00') AS to_ts, DATE('2026-12-02') AS today_local
  UNION ALL
  SELECT 'ES', TIMESTAMP('2026-10-31 23:00:00'),
         TIMESTAMP('2026-11-30 23:00:00'), DATE('2026-12-02')
),
cutoff AS (
  SELECT STR_TO_DATE(
           (SELECT setting_value FROM tenant_settings
             WHERE tenant_id = @t AND setting_key = 'community.consent_cutoff' LIMIT 1),
           '%Y-%m-%d') AS d
),
tot AS (
  SELECT tx.user_id, COALESCE(b.country, 'AR') AS country, u.branch_id,
         SUM(tx.amount) AS aura, MAX(tx.created_at) AS last_at, MAX(tx.id) AS last_id
  FROM aura_transactions tx
  JOIN users u         ON u.id = tx.user_id AND u.tenant_id = @t
  LEFT JOIN branches b ON b.id = u.branch_id AND b.tenant_id = @t
  JOIN win w           ON w.country = COALESCE(b.country, 'AR')
  LEFT JOIN member_profiles mp ON mp.user_id = u.id AND mp.tenant_id = @t
  CROSS JOIN cutoff c
  WHERE tx.tenant_id = @t
    AND tx.created_at >= w.from_ts AND tx.created_at < w.to_ts
    AND ( tx.source_type IN ('attendance','training_completion','goal_plan_completion',
                             'extra_block','stretch','encuentro','social','program_week_completion')
          OR (tx.source_type = 'manual_adjustment' AND tx.reference_type <=> 'attendance_reversal') )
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
  GROUP BY tx.user_id, COALESCE(b.country, 'AR'), u.branch_id
  HAVING SUM(tx.amount) > 0
),
scoped AS (
  SELECT country, CAST(NULL AS SIGNED) AS branch_id, user_id, aura, last_at, last_id FROM tot
  UNION ALL
  SELECT country, branch_id, user_id, aura, last_at, last_id FROM tot
),
ranked AS (
  SELECT country, branch_id, aura,
         ROW_NUMBER() OVER (PARTITION BY country, branch_id
                            ORDER BY aura DESC, last_at ASC, last_id ASC, user_id ASC) AS pos,
         RANK() OVER (PARTITION BY country, branch_id ORDER BY aura DESC) AS puesto
  FROM scoped
)
SELECT r.country                                   AS pais,
       COALESCE(b.name, 'Todas las sedes')         AS sede,
       COUNT(*)                                    AS alumnos_con_aura,
       MAX(IF(pos = 1,  aura, NULL))               AS p1,
       MAX(IF(pos = 2,  aura, NULL))               AS p2,
       MAX(IF(pos = 3,  aura, NULL))               AS p3,
       MAX(IF(pos = 4,  aura, NULL))               AS p4,
       MAX(IF(pos = 5,  aura, NULL))               AS p5,
       MAX(IF(pos = 10, aura, NULL))               AS p10,
       MAX(IF(pos = 3, aura, NULL)) - MAX(IF(pos = 4, aura, NULL)) AS distancia_3_a_4,
       SUM(puesto = 1)                             AS comparten_el_1,
       SUM(puesto <= 3)                            AS alumnos_en_puestos_1_a_3,
       ROUND(AVG(aura))                            AS aura_promedio,
       MAX(IF(pos = CEIL(0.5 * cnt.n), aura, NULL)) AS aura_del_alumno_del_medio
FROM ranked r
JOIN (SELECT country, branch_id, COUNT(*) AS n FROM scoped GROUP BY country, branch_id) cnt
  ON cnt.country = r.country AND cnt.branch_id <=> r.branch_id
LEFT JOIN branches b ON b.id = r.branch_id AND b.tenant_id = @t
GROUP BY r.country, r.branch_id, b.name
ORDER BY r.country, (r.branch_id IS NOT NULL), b.name;
