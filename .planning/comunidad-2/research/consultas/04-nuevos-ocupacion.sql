-- ##valores de membership_kind, plan_category, status de subs
SELECT s.membership_kind, p.plan_category, p.is_trial, COUNT(*) n FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND s.subscription_status='active' GROUP BY 1,2,3 ORDER BY n DESC
-- ##activos presenciales pagos por clases por semana
SELECT p.classes_per_week cpw, p.booking_mode, COUNT(DISTINCT s.user_id) alumnos FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND s.subscription_status='active' AND p.plan_category='presencial' AND p.is_trial=0 AND CURDATE() BETWEEN s.start_date AND s.end_date GROUP BY 1,2 ORDER BY 1,2
-- ##uso del plan: asistencias 4 semanas (26/10 al 22/11) contra lo que permite el plan
SELECT cpw, COUNT(*) alumnos, ROUND(AVG(asis)/4,2) asis_por_semana, ROUND(100*AVG(LEAST(asis/(4*cpw),1)),0) pct_uso_prom, SUM(asis=0) cero, SUM(asis/(4*cpw)<0.5) bajo_mitad, SUM(asis/(4*cpw)>=0.9) casi_todo
FROM (SELECT s.user_id, MAX(p.classes_per_week) cpw, (SELECT COUNT(*) FROM attendance a WHERE a.member_id=s.user_id AND a.attendance_source IN ('qr','manual') AND a.session_date BETWEEN '2026-10-26' AND '2026-11-22') asis
  FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND p.plan_category='presencial' AND p.is_trial=0 AND p.classes_per_week IS NOT NULL AND s.subscription_status IN ('active','expired','completed','changed') AND s.start_date<='2026-10-26' AND s.end_date>='2026-11-22' GROUP BY s.user_id) x GROUP BY cpw ORDER BY cpw
-- ##saldo sin usar al vencer (subs vencidas oct-nov con presupuesto)
SELECT p.classes_per_week cpw, COUNT(*) subs, ROUND(AVG(s.classes_budget),1) presupuesto_prom, ROUND(AVG(s.classes_remaining),1) sobrante_prom, ROUND(100*SUM(s.classes_remaining)/SUM(s.classes_budget),0) pct_sin_usar
FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND p.plan_category='presencial' AND p.is_trial=0 AND s.classes_budget>0 AND s.end_date BETWEEN '2026-10-01' AND '2026-11-22' AND s.subscription_status IN ('expired','completed') GROUP BY cpw ORDER BY cpw
-- ##nuevos: cohorte por mes de primera membresia paga presencial
WITH prim AS (SELECT s.user_id, MIN(s.start_date) d0 FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND p.plan_category='presencial' AND p.is_trial=0 AND s.membership_kind='paga' GROUP BY s.user_id),
coh AS (SELECT pr.user_id, pr.d0, (SELECT COUNT(*) FROM attendance a WHERE a.member_id=pr.user_id AND a.attendance_source IN ('qr','manual') AND a.session_date BETWEEN pr.d0 AND DATE_ADD(pr.d0, INTERVAL 27 DAY)) a28,
  EXISTS(SELECT 1 FROM subscriptions s2 JOIN subscription_plans p2 ON p2.id=s2.plan_id WHERE s2.user_id=pr.user_id AND p2.is_trial=0 AND s2.start_date<=DATE_ADD(pr.d0, INTERVAL 45 DAY) AND s2.end_date>=DATE_ADD(pr.d0, INTERVAL 45 DAY) AND (s2.cancelled_at IS NULL OR s2.cancelled_at>DATE_ADD(pr.d0, INTERVAL 45 DAY))) r45,
  EXISTS(SELECT 1 FROM subscriptions s2 JOIN subscription_plans p2 ON p2.id=s2.plan_id WHERE s2.user_id=pr.user_id AND p2.is_trial=0 AND s2.start_date<=DATE_ADD(pr.d0, INTERVAL 90 DAY) AND s2.end_date>=DATE_ADD(pr.d0, INTERVAL 90 DAY) AND (s2.cancelled_at IS NULL OR s2.cancelled_at>DATE_ADD(pr.d0, INTERVAL 90 DAY))) r90
  FROM prim pr WHERE pr.d0 BETWEEN '2026-05-01' AND '2026-08-25')
SELECT DATE_FORMAT(d0,'%Y-%m') mes, COUNT(*) nuevos, ROUND(AVG(a28),1) asis_28d, SUM(a28=0) cero, ROUND(100*AVG(r45),0) pct_dia45, ROUND(100*AVG(r90),0) pct_dia90 FROM coh GROUP BY mes ORDER BY mes
-- ##nuevos may-ago: permanencia segun asistencias en los primeros 28 dias
WITH prim AS (SELECT s.user_id, MIN(s.start_date) d0 FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND p.plan_category='presencial' AND p.is_trial=0 AND s.membership_kind='paga' GROUP BY s.user_id),
coh AS (SELECT pr.user_id, pr.d0, (SELECT COUNT(*) FROM attendance a WHERE a.member_id=pr.user_id AND a.attendance_source IN ('qr','manual') AND a.session_date BETWEEN pr.d0 AND DATE_ADD(pr.d0, INTERVAL 27 DAY)) a28,
  (SELECT COUNT(*) FROM attendance a WHERE a.member_id=pr.user_id AND a.attendance_source IN ('qr','manual') AND a.session_date BETWEEN pr.d0 AND DATE_ADD(pr.d0, INTERVAL 6 DAY)) a7,
  EXISTS(SELECT 1 FROM subscriptions s2 JOIN subscription_plans p2 ON p2.id=s2.plan_id WHERE s2.user_id=pr.user_id AND p2.is_trial=0 AND s2.start_date<=DATE_ADD(pr.d0, INTERVAL 45 DAY) AND s2.end_date>=DATE_ADD(pr.d0, INTERVAL 45 DAY) AND (s2.cancelled_at IS NULL OR s2.cancelled_at>DATE_ADD(pr.d0, INTERVAL 45 DAY))) r45,
  EXISTS(SELECT 1 FROM subscriptions s2 JOIN subscription_plans p2 ON p2.id=s2.plan_id WHERE s2.user_id=pr.user_id AND p2.is_trial=0 AND s2.start_date<=DATE_ADD(pr.d0, INTERVAL 90 DAY) AND s2.end_date>=DATE_ADD(pr.d0, INTERVAL 90 DAY) AND (s2.cancelled_at IS NULL OR s2.cancelled_at>DATE_ADD(pr.d0, INTERVAL 90 DAY))) r90
  FROM prim pr WHERE pr.d0 BETWEEN '2026-05-01' AND '2026-08-25')
SELECT CASE WHEN a28=0 THEN 'a) 0' WHEN a28<=3 THEN 'b) 1-3' WHEN a28<=7 THEN 'c) 4-7' WHEN a28<=11 THEN 'd) 8-11' ELSE 'e) 12+' END clases_28d, COUNT(*) nuevos, ROUND(100*AVG(r45),0) pct_dia45, ROUND(100*AVG(r90),0) pct_dia90 FROM coh GROUP BY clases_28d ORDER BY clases_28d
-- ##nuevos may-ago: permanencia segun asistencias en la primera semana
WITH prim AS (SELECT s.user_id, MIN(s.start_date) d0 FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND p.plan_category='presencial' AND p.is_trial=0 AND s.membership_kind='paga' GROUP BY s.user_id),
coh AS (SELECT pr.user_id, pr.d0, (SELECT COUNT(*) FROM attendance a WHERE a.member_id=pr.user_id AND a.attendance_source IN ('qr','manual') AND a.session_date BETWEEN pr.d0 AND DATE_ADD(pr.d0, INTERVAL 6 DAY)) a7,
  EXISTS(SELECT 1 FROM subscriptions s2 JOIN subscription_plans p2 ON p2.id=s2.plan_id WHERE s2.user_id=pr.user_id AND p2.is_trial=0 AND s2.start_date<=DATE_ADD(pr.d0, INTERVAL 90 DAY) AND s2.end_date>=DATE_ADD(pr.d0, INTERVAL 90 DAY) AND (s2.cancelled_at IS NULL OR s2.cancelled_at>DATE_ADD(pr.d0, INTERVAL 90 DAY))) r90
  FROM prim pr WHERE pr.d0 BETWEEN '2026-05-01' AND '2026-08-25')
SELECT LEAST(a7,3) clases_semana1, COUNT(*) nuevos, ROUND(100*AVG(r90),0) pct_dia90 FROM coh GROUP BY clases_semana1 ORDER BY clases_semana1
-- ##duracion del primer plan de los nuevos may-ago
WITH prim AS (SELECT s.user_id, MIN(s.start_date) d0 FROM subscriptions s JOIN subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=1 AND p.plan_category='presencial' AND p.is_trial=0 AND s.membership_kind='paga' GROUP BY s.user_id)
SELECT p.duration_days, p.classes_per_week cpw, COUNT(*) n FROM prim pr JOIN subscriptions s ON s.user_id=pr.user_id AND s.start_date=pr.d0 JOIN subscription_plans p ON p.id=s.plan_id AND p.plan_category='presencial' AND p.is_trial=0 WHERE pr.d0 BETWEEN '2026-05-01' AND '2026-08-25' GROUP BY 1,2 ORDER BY n DESC LIMIT 10
