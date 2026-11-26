-- ##ocupacion por franja horaria (4 semanas 26/10 al 22/11, clases regulares, sedes fisicas)
WITH occ AS (SELECT sc.id, b.code, sc.day_of_week dow, HOUR(sc.start_time) h, COALESCE(ac.max_capacity, b.max_capacity) cap,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-10-26' AND '2026-11-22')/4 asis,
  (SELECT COUNT(*) FROM bookings bk WHERE bk.schedule_id=sc.id AND bk.booking_date BETWEEN '2026-10-26' AND '2026-11-22' AND bk.booking_status IN ('reservado','qr_escaneado','confirmado','no_show'))/4 anot
  FROM schedules sc JOIN branches b ON b.id=sc.branch_id JOIN activities ac ON ac.id=sc.activity_id WHERE sc.tenant_id=1 AND sc.is_active=1 AND ac.is_special=0 AND b.is_virtual=0 AND sc.created_at<'2026-10-26')
SELECT CASE WHEN h<9 THEN '1) 06-08' WHEN h<12 THEN '2) 09-11' WHEN h<16 THEN '3) 12-15' WHEN h<18 THEN '4) 16-17' WHEN h<21 THEN '5) 18-20' ELSE '6) 21+' END franja, COUNT(*) horarios, ROUND(AVG(cap),0) cupo_prom, ROUND(AVG(asis),1) asisten_prom, ROUND(100*SUM(asis)/SUM(cap),0) pct_ocup_asis, ROUND(100*SUM(anot)/SUM(cap),0) pct_ocup_anot, SUM(asis/cap<0.3) bajo_30, SUM(asis/cap<0.5) bajo_50, SUM(asis/cap>=0.8) sobre_80
FROM occ GROUP BY franja ORDER BY franja
-- ##ocupacion por sede
WITH occ AS (SELECT sc.id, b.code, COALESCE(ac.max_capacity, b.max_capacity) cap,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-10-26' AND '2026-11-22')/4 asis
  FROM schedules sc JOIN branches b ON b.id=sc.branch_id JOIN activities ac ON ac.id=sc.activity_id WHERE sc.tenant_id=1 AND sc.is_active=1 AND ac.is_special=0 AND b.is_virtual=0 AND sc.created_at<'2026-10-26')
SELECT code, COUNT(*) horarios, ROUND(AVG(cap),0) cupo_prom, ROUND(100*SUM(asis)/SUM(cap),0) pct_ocup, SUM(asis/cap<0.3) bajo_30, SUM(asis/cap<0.5) bajo_50, SUM(asis/cap>=0.8) sobre_80 FROM occ GROUP BY code ORDER BY horarios DESC
-- ##ocupacion por dia de la semana
WITH occ AS (SELECT sc.id, sc.day_of_week dow, COALESCE(ac.max_capacity, b.max_capacity) cap,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-10-26' AND '2026-11-22')/4 asis
  FROM schedules sc JOIN branches b ON b.id=sc.branch_id JOIN activities ac ON ac.id=sc.activity_id WHERE sc.tenant_id=1 AND sc.is_active=1 AND ac.is_special=0 AND b.is_virtual=0 AND sc.created_at<'2026-10-26')
SELECT dow, COUNT(*) horarios, ROUND(100*SUM(asis)/SUM(cap),0) pct_ocup, SUM(asis/cap<0.3) bajo_30 FROM occ GROUP BY dow ORDER BY dow
-- ##estabilidad: horarios bajo 50% en las 2 primeras semanas que siguen bajo 50% en las 2 ultimas
WITH occ AS (SELECT sc.id, COALESCE(ac.max_capacity, b.max_capacity) cap,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-10-26' AND '2026-11-08')/2 a1,
  (SELECT COUNT(*) FROM attendance a WHERE a.schedule_id=sc.id AND a.session_date BETWEEN '2026-11-09' AND '2026-11-22')/2 a2
  FROM schedules sc JOIN branches b ON b.id=sc.branch_id JOIN activities ac ON ac.id=sc.activity_id WHERE sc.tenant_id=1 AND sc.is_active=1 AND ac.is_special=0 AND b.is_virtual=0 AND sc.created_at<'2026-10-26')
SELECT SUM(a1/cap<0.5) valle_antes, SUM(a1/cap<0.5 AND a2/cap<0.5) siguen_valle, SUM(a1/cap>=0.5 AND a2/cap<0.5) pasaron_a_valle, COUNT(*) total FROM occ
-- ##horarios llenos: lista de espera en las 4 semanas
SELECT COUNT(*) reservas_en_espera, COUNT(DISTINCT schedule_id) horarios_con_espera FROM bookings WHERE tenant_id=1 AND booking_date BETWEEN '2026-10-26' AND '2026-11-22' AND booking_status='lista_espera'
