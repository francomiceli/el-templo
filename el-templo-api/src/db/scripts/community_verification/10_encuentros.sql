-- 10_encuentros.sql: dónde se pierde la gente en cada encuentro (fase 231, plan 08, bloque `encuentros`).
--
-- SOLO LECTURA: un único SELECT. Se escribió desde 231-CONTEXT.md y las precisiones
-- del plan 01, SIN mirar el servicio. La base común está en _personas.sql.
--
-- Definiciones que aplica (B-5, PD-23, PD-24):
--   encuentros   los `activo` con fecha dentro de la quincena actual y del país del
--                alcance (el de la sede elegida, o el país pedido)
--   avisados     alumnos del alcance (`alcance`) que recibieron `encuentro_publicado` del grupo
--   leyeron      de los avisados, los que leyeron ese aviso, el recordatorio o el último
--                llamado (read_at no nulo)
--   se anotaron  alumnos del alcance con alguna inscripción, aunque sea baja
--   siguen       de los que se anotaron, los que tienen una inscripción en `asiste`
--   sin aviso    anotados que no están en avisados
--   más de 90    si el aviso (publish_push_queued_at o, si falta, la creación del grupo)
--                tiene más de 90 días al día de hoy ({{hoy}}), avisados, leyeron y sin
--                aviso no se miden: la bandeja se borra. No tienen fila
--   vieron y fueron no se miden: no tienen fila
--
-- Devuelve `clave` y `valor`. Termina con las filas control.
WITH
{{personas}}
,
pais AS (
  SELECT CASE
           WHEN {{sede}} = 0 THEN '{{pais}}'
           ELSE (SELECT bp.country FROM branches bp WHERE bp.tenant_id = 1 AND bp.id = {{sede}})
         END AS codigo
),
gente AS (
  SELECT ac.user_id
  FROM alcance ac
  WHERE ac.ok = 1
),
encs AS (
  SELECT e.id, e.group_id,
         IF(DATEDIFF('{{hoy}}', DATE(COALESCE(g.publish_push_queued_at, g.created_at))) > 90, 1, 0) AS viejo
  FROM encuentros e
  JOIN quincenas q ON q.per = 'act'
  JOIN pais pa ON pa.codigo = e.country
  JOIN encuentro_grupos g ON g.id = e.group_id AND g.tenant_id = 1
  WHERE e.tenant_id = 1
    AND e.status = 'activo'
    AND e.encuentro_date BETWEEN q.inicio AND q.fin
),
avisados AS (
  SELECT e.id AS enc, e.group_id, n.user_id
  FROM encs e
  JOIN member_notifications n ON n.kind = 'encuentro_publicado' AND n.ref_id = e.group_id
  JOIN gente g ON g.user_id = n.user_id
  WHERE n.tenant_id = 1
  GROUP BY e.id, e.group_id, n.user_id
),
leyeron AS (
  SELECT a.enc, a.user_id
  FROM avisados a
  JOIN member_notifications n ON n.user_id = a.user_id
  WHERE n.tenant_id = 1
    AND n.read_at IS NOT NULL
    AND ((n.kind = 'encuentro_publicado' AND n.ref_id = a.group_id)
      OR (n.kind IN ('encuentro_recordatorio', 'encuentro_ultimo_llamado') AND n.ref_id = a.enc))
  GROUP BY a.enc, a.user_id
),
anotados AS (
  SELECT e.id AS enc, i.user_id, MAX(IF(i.status = 'asiste', 1, 0)) AS sigue
  FROM encs e
  JOIN encuentro_inscripciones i ON i.encuentro_id = e.id
  JOIN gente g ON g.user_id = i.user_id
  WHERE i.tenant_id = 1
  GROUP BY e.id, i.user_id
),
c_avisados AS (
  SELECT a.enc, COUNT(*) AS n
  FROM avisados a
  GROUP BY a.enc
),
c_leyeron AS (
  SELECT l.enc, COUNT(*) AS n
  FROM leyeron l
  GROUP BY l.enc
),
c_anotados AS (
  SELECT t.enc, COUNT(*) AS n, SUM(t.sigue) AS siguen
  FROM anotados t
  GROUP BY t.enc
),
c_sin_aviso AS (
  SELECT t.enc, COUNT(*) AS n
  FROM anotados t
  LEFT JOIN avisados a ON a.enc = t.enc AND a.user_id = t.user_id
  WHERE a.user_id IS NULL
  GROUP BY t.enc
),
cuenta AS (
  SELECT e.id AS enc, e.viejo,
         COALESCE(ca.n, 0) AS n_avisados,
         COALESCE(cl.n, 0) AS n_leyeron,
         COALESCE(cn.n, 0) AS n_anotados,
         COALESCE(cn.siguen, 0) AS n_siguen,
         COALESCE(cs.n, 0) AS n_sin_aviso
  FROM encs e
  LEFT JOIN c_avisados ca ON ca.enc = e.id
  LEFT JOIN c_leyeron cl ON cl.enc = e.id
  LEFT JOIN c_anotados cn ON cn.enc = e.id
  LEFT JOIN c_sin_aviso cs ON cs.enc = e.id
)
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.signed.value.count') AS clave, c.n_anotados AS valor FROM cuenta c
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.listed.value.count'), c.n_siguen FROM cuenta c
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.listed.value.ratio.numerator'), c.n_siguen FROM cuenta c
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.listed.value.ratio.denominator'), c.n_anotados FROM cuenta c
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.notified.value.count'), c.n_avisados FROM cuenta c WHERE c.viejo = 0
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.read.value.count'), c.n_leyeron FROM cuenta c WHERE c.viejo = 0
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.read.value.ratio.numerator'), c.n_leyeron FROM cuenta c WHERE c.viejo = 0
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.steps.read.value.ratio.denominator'), c.n_avisados FROM cuenta c WHERE c.viejo = 0
UNION ALL
SELECT CONCAT('encuentros.rows.enc_', c.enc, '.notNotified'), c.n_sin_aviso FROM cuenta c WHERE c.viejo = 0
UNION ALL
SELECT c.clave, c.valor FROM control c;
