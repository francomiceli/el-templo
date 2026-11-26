-- ##regalos por tipo de dador
SELECT giver_kind, aura_gift_status, COUNT(*) regalos, SUM(amount) aura, COUNT(DISTINCT giver_user_id) dadores, COUNT(DISTINCT receiver_user_id) receptores, MIN(DATE(created_at)) desde, MAX(DATE(created_at)) hasta FROM aura_gifts WHERE tenant_id=1 GROUP BY giver_kind, aura_gift_status
-- ##regalos por dia y tipo
SELECT session_date, giver_kind, COUNT(*) n FROM aura_gifts WHERE tenant_id=1 AND aura_gift_status='vigente' GROUP BY session_date, giver_kind ORDER BY session_date, giver_kind
-- ##regalos de profe: por profe (anonimo)
SELECT ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC) profe_n, COUNT(*) regalos, SUM(amount) aura, COUNT(DISTINCT receiver_user_id) alumnos_distintos, COUNT(DISTINCT COALESCE(coach_gift_date, session_date)) dias, MAX(c) max_a_un_mismo_alumno
FROM (SELECT g.*, COUNT(*) OVER (PARTITION BY giver_user_id, receiver_user_id) c FROM aura_gifts g WHERE tenant_id=1 AND giver_kind<>'alumno' AND aura_gift_status='vigente') x GROUP BY giver_user_id ORDER BY regalos DESC
-- ##valores de giver_kind y motivos
SELECT giver_kind, reason, COUNT(*) n FROM aura_gifts WHERE tenant_id=1 AND aura_gift_status='vigente' GROUP BY giver_kind, reason ORDER BY giver_kind, n DESC
-- ##receptores: cuanto recibio cada uno (tramos)
SELECT recibidos, COUNT(*) personas FROM (SELECT receiver_user_id, COUNT(*) recibidos FROM aura_gifts WHERE tenant_id=1 AND aura_gift_status='vigente' GROUP BY receiver_user_id) x GROUP BY recibidos ORDER BY recibidos
-- ##alumnos que regalan: asistencias con oportunidad vs regalos dados desde 20/11
SELECT (SELECT COUNT(*) FROM attendance a WHERE a.tenant_id=1 AND a.session_date>='2026-11-20' AND a.attendance_source IN ('qr','manual')) asistencias, (SELECT COUNT(DISTINCT member_id) FROM attendance a WHERE a.tenant_id=1 AND a.session_date>='2026-11-20' AND a.attendance_source IN ('qr','manual')) asistentes, (SELECT COUNT(*) FROM aura_gifts WHERE tenant_id=1 AND giver_kind='alumno' AND aura_gift_status='vigente') regalos_alumno, (SELECT COUNT(DISTINCT giver_user_id) FROM aura_gifts WHERE tenant_id=1 AND giver_kind='alumno' AND aura_gift_status='vigente') alumnos_que_regalaron
-- ##asistencia por fuente y sede, noviembre
SELECT b.code, b.country, SUM(a.attendance_source='qr') qr, SUM(a.attendance_source='manual') manual, SUM(a.attendance_source LIKE 'wellhub%') wellhub, ROUND(100*SUM(a.attendance_source='manual')/NULLIF(SUM(a.attendance_source IN ('qr','manual')),0),1) pct_manual, COUNT(DISTINCT CASE WHEN a.attendance_source='manual' THEN a.member_id END) personas_manual, COUNT(DISTINCT CASE WHEN a.attendance_source IN ('qr','manual') THEN a.member_id END) personas
FROM attendance a JOIN branches b ON b.id=a.branch_id WHERE a.tenant_id=1 AND a.session_date>='2026-11-01' GROUP BY b.code, b.country ORDER BY personas DESC
-- ##asistencia manual por mes
SELECT DATE_FORMAT(session_date,'%Y-%m') mes, SUM(attendance_source='qr') qr, SUM(attendance_source='manual') manual, ROUND(100*SUM(attendance_source='manual')/NULLIF(SUM(attendance_source IN ('qr','manual')),0),1) pct_manual FROM attendance WHERE tenant_id=1 AND session_date>='2026-06-01' GROUP BY mes ORDER BY mes
-- ##manual: con horario o sin horario (forzado), noviembre
SELECT (schedule_id IS NULL) sin_horario, COUNT(*) n FROM attendance WHERE tenant_id=1 AND session_date>='2026-11-01' AND attendance_source='manual' GROUP BY sin_horario
-- ##manual: concentracion por alumno, noviembre
SELECT CASE WHEN m=0 THEN '0 manuales' WHEN m=t THEN 'todas manuales' WHEN m/t>=0.5 THEN 'mitad o mas' ELSE 'algunas' END grupo, COUNT(*) alumnos, SUM(m) manuales, SUM(t) total FROM (SELECT member_id, SUM(attendance_source='manual') m, COUNT(*) t FROM attendance WHERE tenant_id=1 AND session_date>='2026-11-01' AND attendance_source IN ('qr','manual') GROUP BY member_id) x GROUP BY grupo
-- ##no-show y cancelado por semana (lo que sobrevive)
SELECT YEARWEEK(booking_date,1) sem, SUM(booking_status='no_show') no_show, SUM(booking_status='cancelado') cancelado, SUM(booking_status IN ('qr_escaneado','confirmado')) asistio, SUM(booking_status='reservado') reservado FROM bookings WHERE tenant_id=1 AND booking_date BETWEEN '2026-10-26' AND '2026-11-25' AND is_trial=0 GROUP BY sem ORDER BY sem
