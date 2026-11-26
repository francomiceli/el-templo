-- ##sede PARK
SELECT code, is_active, is_virtual, country, max_capacity, DATE(created_at) creada, (SELECT COUNT(*) FROM users u WHERE u.branch_id=b.id AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL) activos, (SELECT MAX(session_date) FROM attendance a WHERE a.branch_id=b.id) ultima_asistencia FROM branches b WHERE b.tenant_id=1 AND b.code='PARK'
-- ##ocupacion por franja sin PARK
WITH occ AS (SELECT sc.id, HOUR(sc.start_time) h, COALESCE(ac.max_capacity, b.max_capacity) cap,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-10-26' AND '2026-11-22')/4 asis,
  (SELECT COUNT(*) FROM bookings bk WHERE bk.schedule_id=sc.id AND bk.booking_date BETWEEN '2026-10-26' AND '2026-11-22' AND bk.booking_status IN ('reservado','qr_escaneado','confirmado','no_show'))/4 anot
  FROM schedules sc JOIN branches b ON b.id=sc.branch_id JOIN activities ac ON ac.id=sc.activity_id WHERE sc.tenant_id=1 AND sc.is_active=1 AND ac.is_special=0 AND b.is_virtual=0 AND b.code<>'PARK' AND sc.created_at<'2026-10-26')
SELECT CASE WHEN h<9 THEN '1) 06-08' WHEN h<12 THEN '2) 09-11' WHEN h<16 THEN '3) 12-15' WHEN h<18 THEN '4) 16-17' WHEN h<21 THEN '5) 18-20' ELSE '6) 21+' END franja, COUNT(*) horarios, ROUND(AVG(cap),0) cupo_prom, ROUND(AVG(asis),1) asisten_prom, ROUND(100*SUM(asis)/SUM(cap),0) pct_ocup_asis, ROUND(100*SUM(anot)/SUM(cap),0) pct_ocup_anot, SUM(asis/cap<0.5) bajo_50, SUM(asis/cap>=0.8) sobre_80
FROM occ GROUP BY franja ORDER BY franja
-- ##total sin PARK
WITH occ AS (SELECT sc.id, COALESCE(ac.max_capacity, b.max_capacity) cap,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-10-26' AND '2026-11-22')/4 asis
  FROM schedules sc JOIN branches b ON b.id=sc.branch_id JOIN activities ac ON ac.id=sc.activity_id WHERE sc.tenant_id=1 AND sc.is_active=1 AND ac.is_special=0 AND b.is_virtual=0 AND b.code<>'PARK' AND sc.created_at<'2026-10-26')
SELECT COUNT(*) horarios, ROUND(100*SUM(asis)/SUM(cap),0) pct_ocup, SUM(asis/cap<0.5) bajo_50, SUM(asis/cap>=0.8) sobre_80, ROUND(AVG(asis),1) asisten_prom, ROUND(AVG(cap),0) cupo_prom FROM occ
