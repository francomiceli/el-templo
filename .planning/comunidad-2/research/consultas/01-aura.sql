-- ##activos por pais
SELECT b.country, COUNT(*) activos FROM users u JOIN branches b ON b.id=u.branch_id WHERE u.tenant_id=1 AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL GROUP BY b.country
-- ##aura activos: tramos
SELECT CASE WHEN bal=0 THEN '0' WHEN bal<25 THEN '1-24' WHEN bal<50 THEN '25-49' WHEN bal<100 THEN '50-99' WHEN bal<200 THEN '100-199' WHEN bal<300 THEN '200-299' WHEN bal<500 THEN '300-499' WHEN bal<700 THEN '500-699' ELSE '700+' END tramo, COUNT(*) n, MIN(bal) mn, MAX(bal) mx
FROM (SELECT COALESCE(ab.balance,0) bal FROM users u LEFT JOIN aura_balances ab ON ab.user_id=u.id WHERE u.tenant_id=1 AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL) x GROUP BY tramo ORDER BY mn
-- ##aura activos: percentiles
SELECT MAX(CASE WHEN pr<=0.10 THEN bal END) p10, MAX(CASE WHEN pr<=0.25 THEN bal END) p25, MAX(CASE WHEN pr<=0.50 THEN bal END) p50, MAX(CASE WHEN pr<=0.75 THEN bal END) p75, MAX(CASE WHEN pr<=0.90 THEN bal END) p90, MAX(CASE WHEN pr<=0.95 THEN bal END) p95, MAX(CASE WHEN pr<=0.99 THEN bal END) p99, MAX(bal) mx, COUNT(*) n, ROUND(AVG(bal),1) prom
FROM (SELECT bal, PERCENT_RANK() OVER (ORDER BY bal) pr FROM (SELECT COALESCE(ab.balance,0) bal FROM users u LEFT JOIN aura_balances ab ON ab.user_id=u.id WHERE u.tenant_id=1 AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL) x) y
-- ##aura activos: puestos clave
SELECT rn puesto, bal FROM (SELECT COALESCE(ab.balance,0) bal, ROW_NUMBER() OVER (ORDER BY COALESCE(ab.balance,0) DESC) rn FROM users u LEFT JOIN aura_balances ab ON ab.user_id=u.id WHERE u.tenant_id=1 AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL) x WHERE rn IN (1,2,3,5,10,20,50,100,200,300,600)
-- ##aura en no activos (reactivacion): tramos por estado
SELECT u.status, COUNT(*) n, SUM(ab.balance>=100) con_100, SUM(ab.balance>=200) con_200, SUM(ab.balance>=300) con_300, MAX(ab.balance) mx
FROM users u JOIN aura_balances ab ON ab.user_id=u.id WHERE u.tenant_id=1 AND u.role='member' AND u.deleted_at IS NULL AND u.status<>'activo' AND ab.balance>0 GROUP BY u.status
-- ##aura por fuente desde 19/11
SELECT source_type, reference_type, COUNT(*) movs, SUM(amount) total, COUNT(DISTINCT user_id) personas FROM aura_transactions WHERE tenant_id=1 AND created_at>='2026-11-19 03:00:00' GROUP BY source_type, reference_type ORDER BY total DESC
-- ##aura por fuente historico 2026
SELECT source_type, COUNT(*) movs, SUM(amount) total, COUNT(DISTINCT user_id) personas, MIN(DATE(created_at)) desde FROM aura_transactions WHERE tenant_id=1 GROUP BY source_type ORDER BY total DESC
-- ##visibilidad comunidad en activos
SELECT b.country, CASE WHEN mp.community_visible IS NULL THEN 'sin tocar' WHEN mp.community_visible=1 THEN 'visible elegido' ELSE 'oculto elegido' END estado, COUNT(*) n
FROM users u JOIN branches b ON b.id=u.branch_id LEFT JOIN member_profiles mp ON mp.user_id=u.id WHERE u.tenant_id=1 AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL GROUP BY b.country, estado
-- ##menores en activos
SELECT SUM(date_of_birth IS NULL) sin_fecha, SUM(date_of_birth > DATE_SUB(CURDATE(), INTERVAL 18 YEAR)) menores, COUNT(*) n FROM users u WHERE u.tenant_id=1 AND u.role='member' AND u.status='activo' AND u.deleted_at IS NULL
