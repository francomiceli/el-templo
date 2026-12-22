-- _personas.sql: base común de las consultas de verificación (fase 231, plan 07).
--
-- SOLO LECTURA. No es una consulta por sí sola: son las CTE que `compare-lib.ts`
-- inserta al principio de cada consulta numerada. Las consultas están escritas
-- desde 231-CONTEXT.md y las precisiones del plan 01, SIN mirar el servicio.
--
-- Qué arma, en orden:
--   quincenas    la elegida (act) y la anterior (ant), de lunes a domingo (D-01)
--   zonas        desfase horario de cada zona por tramos (D-09, D-20). Buenos Aires
--                -3 todo el año y Madrid +1 o +2. LA TABLA LLEGA HASTA EL 29 DE
--                OCTUBRE DE 2028: después hay que extenderla. Nunca CONVERT_TZ,
--                que con nombres de zona da NULL en producción. El primer tramo de
--                cada zona arranca en 1970 para cubrir el primer día de app de D-21
--                (sin límite hacia atrás): el desfase exacto de fechas tan viejas no
--                cambia el resultado, porque solo se compara con el día siguiente al
--                cierre de la quincena
--   alumnos      role member sin deleted_at, con la zona y la sede de su ficha (D-14, PD-03)
--   asist        asistencias de las dos quincenas por session_date (PD-04), con su id,
--                su horario y cómo se tomó (QR, a mano, Wellhub)
--   sede_q       sede de la persona en la quincena: más asistencias, después la
--                asistencia más reciente, después el id menor (D-10, D-15, PD-05)
--   dias_*       días en que la persona abrió la app: ingreso, apertura de lista
--                (primera y última) y regalo dado (PD-07, PD-08, D-09). Cada instante
--                se pasa al día de la zona de su sede de ficha. Se acotan con dos
--                días de margen alrededor de las dos quincenas
--   dados        regalos vigentes de alumno, por la fecha de la clase (PD-06)
--   recibidos    regalos vigentes recibidos de un compañero o de un profe, por la
--                fecha de la clase, con el tipo de quien dio (PD-06)
--   personas     una fila por quincena y persona con grupo (PD-09, D-02), asistencias,
--                sede, país, cartel (D-18), si recibió Aura hasta el cierre (D-05) y
--                si entra en el alcance pedido (D-23, PD-24)
--   alcance      todos los alumnos con su `ok` de alcance: la sede de la quincena
--                actual o, si no asistió, la de su ficha (PD-24, compartir y encuentros)
--   asistentes   quienes asistieron en alguna de las dos quincenas
--   primer_uso, primer_dia
--                primera señal de app de cada asistente, SIN límite hacia atrás, y su
--                día en la zona de su ficha (D-21, PD-20). Un MIN por persona
--   franja       franja de asistencia (1 a 4) y de antigüedad (1 a 4) por persona y
--                quincena (D-06, PD-10)
--   susc_cand, susc_q, plan_q
--                suscripción vigente el octavo día de la quincena y fila de plan (D-16, PD-11)
--   telefono     plataforma por persona (D-11, PD-12)
--   rasgos       los ocho rasgos por persona y quincena (PD-13)
--   control      chequeos que tienen que dar 0
--
-- Datos que entran desde afuera: inicio de la quincena, sede (0 es todas) y país.
-- tenant_id = 1 es El Templo, literal en cada tabla.
quincenas AS (
  SELECT 'act' AS per,
         DATE('{{inicio}}') AS inicio,
         DATE_ADD(DATE('{{inicio}}'), INTERVAL 13 DAY) AS fin
  UNION ALL
  SELECT 'ant',
         DATE_SUB(DATE('{{inicio}}'), INTERVAL 14 DAY),
         DATE_SUB(DATE('{{inicio}}'), INTERVAL 1 DAY)
),
zonas AS (
  SELECT 'America/Argentina/Buenos_Aires' AS nombre,
         TIMESTAMP('1970-01-01 00:00:00') AS desde_utc,
         TIMESTAMP('2028-10-29 01:00:00') AS hasta_utc,
         -3 AS horas
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('1970-01-01 00:00:00'), TIMESTAMP('2024-03-31 01:00:00'), 1
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2024-03-31 01:00:00'), TIMESTAMP('2024-10-27 01:00:00'), 2
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2024-10-27 01:00:00'), TIMESTAMP('2025-03-30 01:00:00'), 1
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2025-03-30 01:00:00'), TIMESTAMP('2025-10-26 01:00:00'), 2
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2025-10-26 01:00:00'), TIMESTAMP('2026-03-29 01:00:00'), 1
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2026-03-29 01:00:00'), TIMESTAMP('2026-10-25 01:00:00'), 2
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2026-10-25 01:00:00'), TIMESTAMP('2027-03-28 01:00:00'), 1
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2027-03-28 01:00:00'), TIMESTAMP('2027-10-31 01:00:00'), 2
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2027-10-31 01:00:00'), TIMESTAMP('2028-03-26 01:00:00'), 1
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2028-03-26 01:00:00'), TIMESTAMP('2028-10-29 01:00:00'), 2
),
alumnos AS (
  SELECT u.id AS user_id, b.timezone AS zona, u.branch_id AS ficha
  FROM users u
  JOIN branches b ON b.id = u.branch_id AND b.tenant_id = 1
  WHERE u.tenant_id = 1
    AND u.role = 'member'
    AND u.deleted_at IS NULL
),
asist AS (
  SELECT a.id AS att_id, a.member_id AS user_id, a.branch_id, a.schedule_id, a.session_date AS fecha,
         a.attendance_source AS source, q.per
  FROM attendance a
  JOIN quincenas q ON a.session_date BETWEEN q.inicio AND q.fin
  JOIN alumnos al ON al.user_id = a.member_id
  WHERE a.tenant_id = 1
),
asist_n AS (
  SELECT s.user_id, s.per, COUNT(*) AS n
  FROM asist s
  GROUP BY s.user_id, s.per
),
sede_q AS (
  SELECT t.user_id, t.per, t.branch_id
  FROM (
    SELECT s.user_id, s.per, s.branch_id,
           ROW_NUMBER() OVER (
             PARTITION BY s.user_id, s.per
             ORDER BY COUNT(*) DESC, MAX(s.fecha) DESC, s.branch_id ASC
           ) AS pos
    FROM asist s
    GROUP BY s.user_id, s.per, s.branch_id
  ) t
  WHERE t.pos = 1
),
dias_login AS (
  SELECT l.user_id, DATE(DATE_ADD(l.logged_in_at, INTERVAL z.horas HOUR)) AS dia
  FROM member_logins l
  JOIN alumnos al ON al.user_id = l.user_id
  JOIN zonas z ON z.nombre = al.zona
              AND l.logged_in_at >= z.desde_utc
              AND l.logged_in_at < z.hasta_utc
  WHERE l.tenant_id = 1
    AND l.logged_in_at >= DATE_SUB(DATE('{{inicio}}'), INTERVAL 17 DAY)
    AND l.logged_in_at < DATE_ADD(DATE('{{inicio}}'), INTERVAL 17 DAY)
),
dias_lista AS (
  SELECT x.user_id, x.dia
  FROM (
    SELECT o.user_id, DATE(DATE_ADD(o.first_opened_at, INTERVAL z.horas HOUR)) AS dia
    FROM community_list_opens o
    JOIN alumnos al ON al.user_id = o.user_id
    JOIN zonas z ON z.nombre = al.zona
                AND o.first_opened_at >= z.desde_utc
                AND o.first_opened_at < z.hasta_utc
    WHERE o.tenant_id = 1
      AND o.first_opened_at >= DATE_SUB(DATE('{{inicio}}'), INTERVAL 17 DAY)
      AND o.first_opened_at < DATE_ADD(DATE('{{inicio}}'), INTERVAL 17 DAY)
    UNION
    SELECT o.user_id, DATE(DATE_ADD(o.last_opened_at, INTERVAL z.horas HOUR)) AS dia
    FROM community_list_opens o
    JOIN alumnos al ON al.user_id = o.user_id
    JOIN zonas z ON z.nombre = al.zona
                AND o.last_opened_at >= z.desde_utc
                AND o.last_opened_at < z.hasta_utc
    WHERE o.tenant_id = 1
      AND o.last_opened_at >= DATE_SUB(DATE('{{inicio}}'), INTERVAL 17 DAY)
      AND o.last_opened_at < DATE_ADD(DATE('{{inicio}}'), INTERVAL 17 DAY)
  ) x
),
dias_regalo AS (
  SELECT g.giver_user_id AS user_id, DATE(DATE_ADD(g.created_at, INTERVAL z.horas HOUR)) AS dia
  FROM aura_gifts g
  JOIN alumnos al ON al.user_id = g.giver_user_id
  JOIN zonas z ON z.nombre = al.zona
              AND g.created_at >= z.desde_utc
              AND g.created_at < z.hasta_utc
  WHERE g.tenant_id = 1
    AND g.aura_gift_status = 'vigente'
    AND g.created_at >= DATE_SUB(DATE('{{inicio}}'), INTERVAL 17 DAY)
    AND g.created_at < DATE_ADD(DATE('{{inicio}}'), INTERVAL 17 DAY)
),
dias_app AS (
  SELECT d.user_id, d.dia FROM dias_login d
  UNION
  SELECT d.user_id, d.dia FROM dias_lista d
  UNION
  SELECT d.user_id, d.dia FROM dias_regalo d
),
dados AS (
  SELECT g.giver_user_id AS user_id, g.session_date AS fecha
  FROM aura_gifts g
  JOIN alumnos al ON al.user_id = g.giver_user_id
  WHERE g.tenant_id = 1
    AND g.giver_kind = 'alumno'
    AND g.aura_gift_status = 'vigente'
    AND g.session_date >= DATE_SUB(DATE('{{inicio}}'), INTERVAL 14 DAY)
    AND g.session_date <= DATE_ADD(DATE('{{inicio}}'), INTERVAL 13 DAY)
),
recibidos AS (
  SELECT g.receiver_user_id AS user_id, g.session_date AS fecha, g.giver_kind AS tipo
  FROM aura_gifts g
  JOIN alumnos al ON al.user_id = g.receiver_user_id
  WHERE g.tenant_id = 1
    AND g.aura_gift_status = 'vigente'
    AND g.session_date <= DATE_ADD(DATE('{{inicio}}'), INTERVAL 13 DAY)
),
personas AS (
  SELECT n.per,
         n.user_id,
         n.n AS asistencias,
         s.branch_id AS sede,
         b.country AS pais,
         CASE
           WHEN EXISTS (SELECT 1 FROM dados d
                        WHERE d.user_id = n.user_id AND d.fecha BETWEEN q.inicio AND q.fin) THEN 'gives'
           WHEN EXISTS (SELECT 1 FROM dias_lista d
                        WHERE d.user_id = n.user_id AND d.dia BETWEEN q.inicio AND q.fin) THEN 'watches'
           WHEN EXISTS (SELECT 1 FROM dias_app d
                        WHERE d.user_id = n.user_id AND d.dia BETWEEN q.inicio AND q.fin) THEN 'app_only'
           ELSE 'no_app'
         END AS grupo,
         COALESCE(mp.community_consent, 'sin_respuesta') AS cartel,
         EXISTS (SELECT 1 FROM recibidos r
                 WHERE r.user_id = n.user_id AND r.fecha <= q.fin) AS recibio,
         CASE
           WHEN {{sede}} = 0 AND b.country = '{{pais}}' THEN 1
           WHEN {{sede}} <> 0 AND b.id = {{sede}} THEN 1
           ELSE 0
         END AS ok
  FROM asist_n n
  JOIN quincenas q ON q.per = n.per
  JOIN sede_q s ON s.user_id = n.user_id AND s.per = n.per
  JOIN branches b ON b.id = s.branch_id AND b.tenant_id = 1
  LEFT JOIN member_profiles mp ON mp.user_id = n.user_id AND mp.tenant_id = 1
),
alcance AS (
  SELECT al.user_id,
         CASE
           WHEN {{sede}} = 0 AND bf.country = '{{pais}}' THEN 1
           WHEN {{sede}} <> 0 AND bf.id = {{sede}} THEN 1
           ELSE 0
         END AS ok
  FROM alumnos al
  LEFT JOIN sede_q sa ON sa.user_id = al.user_id AND sa.per = 'act'
  JOIN branches bf ON bf.id = COALESCE(sa.branch_id, al.ficha) AND bf.tenant_id = 1
),
asistentes AS (
  SELECT s.user_id
  FROM sede_q s
  GROUP BY s.user_id
),
primer_uso AS (
  SELECT x.user_id, MIN(x.t) AS t
  FROM (
    SELECT l.user_id, MIN(l.logged_in_at) AS t
    FROM member_logins l
    JOIN asistentes s ON s.user_id = l.user_id
    WHERE l.tenant_id = 1
    GROUP BY l.user_id
    UNION ALL
    SELECT o.user_id, MIN(o.first_opened_at)
    FROM community_list_opens o
    JOIN asistentes s ON s.user_id = o.user_id
    WHERE o.tenant_id = 1
    GROUP BY o.user_id
    UNION ALL
    SELECT g.giver_user_id, MIN(g.created_at)
    FROM aura_gifts g
    JOIN asistentes s ON s.user_id = g.giver_user_id
    WHERE g.tenant_id = 1
      AND g.aura_gift_status = 'vigente'
    GROUP BY g.giver_user_id
  ) x
  GROUP BY x.user_id
),
primer_dia AS (
  SELECT u.user_id, DATE(DATE_ADD(u.t, INTERVAL z.horas HOUR)) AS dia
  FROM primer_uso u
  JOIN alumnos al ON al.user_id = u.user_id
  JOIN zonas z ON z.nombre = al.zona
              AND u.t >= z.desde_utc
              AND u.t < z.hasta_utc
),
primera_asist AS (
  SELECT a.member_id AS user_id, MIN(a.session_date) AS fecha
  FROM attendance a
  JOIN asistentes s ON s.user_id = a.member_id
  WHERE a.tenant_id = 1
  GROUP BY a.member_id
),
primera_susc AS (
  SELECT sb.user_id, MIN(sb.start_date) AS fecha
  FROM subscriptions sb
  JOIN subscription_plans sp ON sp.id = sb.plan_id AND sp.tenant_id = 1
  JOIN asistentes s ON s.user_id = sb.user_id
  WHERE sb.tenant_id = 1
    AND sp.is_trial = 0
  GROUP BY sb.user_id
),
franja AS (
  SELECT t.per, t.user_id,
         CASE
           WHEN t.asistencias >= 7 THEN 4
           WHEN t.asistencias >= 5 THEN 3
           WHEN t.asistencias >= 3 THEN 2
           ELSE 1
         END AS fa,
         CASE
           WHEN t.dias < 30 THEN 1
           WHEN t.dias < 90 THEN 2
           WHEN t.dias < 365 THEN 3
           ELSE 4
         END AS fn
  FROM (
    SELECT n.per, n.user_id, n.n AS asistencias,
           DATEDIFF(q.inicio, LEAST(pa.fecha, COALESCE(ps.fecha, pa.fecha))) AS dias
    FROM asist_n n
    JOIN quincenas q ON q.per = n.per
    JOIN primera_asist pa ON pa.user_id = n.user_id
    LEFT JOIN primera_susc ps ON ps.user_id = n.user_id
  ) t
),
susc_cand AS (
  SELECT n.per, n.user_id,
         CASE
           WHEN sp.is_trial = 1 THEN 'trial'
           WHEN sb.membership_kind <> 'paga' THEN 'bonus'
           WHEN sp.duration_days <= 31 THEN 'monthly'
           WHEN sp.duration_days <= 120 THEN '3to4m'
           ELSE '6m_plus'
         END AS fila,
         ROW_NUMBER() OVER (
           PARTITION BY n.per, n.user_id
           ORDER BY sp.duration_days DESC, sp.is_trial ASC, sb.id DESC
         ) AS pos
  FROM asist_n n
  JOIN quincenas q ON q.per = n.per
  JOIN alumnos al ON al.user_id = n.user_id
  JOIN subscriptions sb ON sb.user_id = n.user_id AND sb.tenant_id = 1
  JOIN subscription_plans sp ON sp.id = sb.plan_id AND sp.tenant_id = 1
  LEFT JOIN zonas z ON z.nombre = al.zona
                   AND sb.cancelled_at >= z.desde_utc
                   AND sb.cancelled_at < z.hasta_utc
  WHERE sb.start_date <= DATE_ADD(q.inicio, INTERVAL 7 DAY)
    AND (sb.end_date IS NULL OR sb.end_date >= DATE_ADD(q.inicio, INTERVAL 7 DAY))
    AND (sb.subscription_status <> 'cancelled'
         OR sb.cancelled_at IS NULL
         OR (DATE(DATE_ADD(sb.cancelled_at, INTERVAL z.horas HOUR)) > sb.start_date
             AND DATE(DATE_ADD(sb.cancelled_at, INTERVAL z.horas HOUR)) >= DATE_ADD(q.inicio, INTERVAL 7 DAY)))
),
susc_q AS (
  SELECT c.per, c.user_id, c.fila
  FROM susc_cand c
  WHERE c.pos = 1
),
wellhub_q AS (
  SELECT DISTINCT s.per, s.user_id
  FROM asist s
  WHERE s.source IN ('wellhub', 'wellhub_manual')
),
plan_q AS (
  SELECT n.per, n.user_id,
         COALESCE(sq.fila, IF(w.user_id IS NOT NULL, 'wellhub', 'none')) AS fila
  FROM asist_n n
  LEFT JOIN susc_q sq ON sq.per = n.per AND sq.user_id = n.user_id
  LEFT JOIN wellhub_q w ON w.per = n.per AND w.user_id = n.user_id
),
tel_t AS (
  SELECT l.user_id, MAX(l.logged_in_at) AS t
  FROM member_logins l
  JOIN asistentes s ON s.user_id = l.user_id
  WHERE l.tenant_id = 1
    AND l.platform IS NOT NULL
  GROUP BY l.user_id
),
tel_id AS (
  SELECT l.user_id, MAX(l.id) AS id
  FROM member_logins l
  JOIN tel_t t ON t.user_id = l.user_id AND t.t = l.logged_in_at
  WHERE l.tenant_id = 1
    AND l.platform IS NOT NULL
  GROUP BY l.user_id
),
tokens_u AS (
  SELECT d.user_id, COUNT(DISTINCT d.device_platform) AS n, MIN(d.device_platform) AS plataforma
  FROM device_tokens d
  JOIN asistentes s ON s.user_id = d.user_id
  WHERE d.tenant_id = 1
  GROUP BY d.user_id
),
telefono AS (
  SELECT s.user_id,
         CASE
           WHEN ml.platform IS NOT NULL THEN ml.platform
           WHEN tk.n = 1 THEN tk.plataforma
           ELSE 'unknown'
         END AS valor
  FROM asistentes s
  LEFT JOIN tel_id i ON i.user_id = s.user_id
  LEFT JOIN member_logins ml ON ml.id = i.id AND ml.tenant_id = 1
  LEFT JOIN tokens_u tk ON tk.user_id = s.user_id
),
rec_q AS (
  SELECT q.per, r.user_id,
         MAX(IF(r.tipo = 'alumno', 1, 0)) AS peer,
         MAX(IF(r.tipo = 'profe', 1, 0)) AS coach
  FROM recibidos r
  JOIN quincenas q ON r.fecha BETWEEN q.inicio AND q.fin
  GROUP BY q.per, r.user_id
),
foto_u AS (
  SELECT DISTINCT mf.user_id
  FROM member_photos mf
  JOIN asistentes s ON s.user_id = mf.user_id
  WHERE mf.tenant_id = 1
    AND mf.member_photo_status = 'aprobada'
),
token_u AS (
  SELECT DISTINCT d.user_id
  FROM device_tokens d
  JOIN asistentes s ON s.user_id = d.user_id
  WHERE d.tenant_id = 1
),
dias_q AS (
  SELECT q.per, d.user_id, COUNT(DISTINCT d.dia) AS dias
  FROM dias_app d
  JOIN quincenas q ON d.dia BETWEEN q.inicio AND q.fin
  GROUP BY q.per, d.user_id
),
pares AS (
  SELECT x.per, x.user_id, y.user_id AS otro
  FROM asist x
  JOIN asist y ON y.per = x.per
              AND y.schedule_id = x.schedule_id
              AND y.fecha = x.fecha
              AND y.user_id <> x.user_id
  WHERE x.schedule_id IS NOT NULL
  GROUP BY x.per, x.user_id, y.user_id
  HAVING COUNT(DISTINCT x.schedule_id, x.fecha) >= 3
),
habituales_q AS (
  SELECT t.per, t.user_id, COUNT(*) AS otros
  FROM pares t
  GROUP BY t.per, t.user_id
),
horas AS (
  SELECT a.per, a.user_id, sc.start_time AS hora, COUNT(*) AS n
  FROM asist a
  JOIN schedules sc ON sc.id = a.schedule_id AND sc.tenant_id = 1
  GROUP BY a.per, a.user_id, sc.start_time
),
horas_q AS (
  SELECT h.per, h.user_id, SUM(h.n) AS total, MAX(h.n) AS mayor
  FROM horas h
  GROUP BY h.per, h.user_id
),
rasgos AS (
  SELECT n.per, n.user_id,
         IF(COALESCE(rq.peer, 0) = 1, 1, 0) AS received_peer,
         IF(fu.user_id IS NOT NULL, 1, 0) AS photo,
         IF(COALESCE(rq.coach, 0) = 1, 1, 0) AS received_coach,
         IF(COALESCE(dq.dias, 0) >= 8, 1, 0) AS app_8_days,
         IF(mp.community_consent = 'acepto', 1, 0) AS accepted,
         IF(COALESCE(hq.otros, 0) >= 3, 1, 0) AS habitual_3,
         IF(COALESCE(oq.total, 0) >= 3 AND 5 * oq.mayor >= 3 * oq.total, 1, 0) AS same_time,
         IF(tu.user_id IS NOT NULL, 1, 0) AS push
  FROM asist_n n
  LEFT JOIN rec_q rq ON rq.per = n.per AND rq.user_id = n.user_id
  LEFT JOIN foto_u fu ON fu.user_id = n.user_id
  LEFT JOIN dias_q dq ON dq.per = n.per AND dq.user_id = n.user_id
  LEFT JOIN habituales_q hq ON hq.per = n.per AND hq.user_id = n.user_id
  LEFT JOIN horas_q oq ON oq.per = n.per AND oq.user_id = n.user_id
  LEFT JOIN token_u tu ON tu.user_id = n.user_id
  LEFT JOIN member_profiles mp ON mp.user_id = n.user_id AND mp.tenant_id = 1
),
control AS (
  SELECT 'control.sedes_sin_zona' AS clave, COUNT(*) AS valor
  FROM branches b
  WHERE b.tenant_id = 1
    AND b.timezone NOT IN (SELECT z.nombre FROM zonas z)
  UNION ALL
  SELECT 'control.zonas_vencidas',
         IF(DATE_ADD(DATE('{{inicio}}'), INTERVAL 16 DAY) >= DATE('2028-10-29'), 1, 0)
)
