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
--                que con nombres de zona da NULL en producción
--   alumnos      role member sin deleted_at, con la zona de su sede de ficha (D-14, PD-03)
--   asist        asistencias de las dos quincenas por session_date (PD-04)
--   sede_q       sede de la persona en la quincena: más asistencias, después la
--                asistencia más reciente, después el id menor (D-10, D-15, PD-05)
--   dias_*       días en que la persona abrió la app: ingreso, apertura de lista
--                (primera y última) y regalo dado (PD-07, PD-08, D-09). Cada instante
--                se pasa al día de la zona de su sede de ficha. Se acotan con dos
--                días de margen alrededor de las dos quincenas
--   dados        regalos vigentes de alumno, por la fecha de la clase (PD-06)
--   recibidos    regalos vigentes recibidos de un compañero o de un profe, por la
--                fecha de la clase (PD-06)
--   personas     una fila por quincena y persona con grupo (PD-09, D-02), asistencias,
--                sede, país, cartel (D-18), si recibió Aura hasta el cierre (D-05) y
--                si entra en el alcance pedido (D-23, PD-24)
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
         TIMESTAMP('2024-01-01 00:00:00') AS desde_utc,
         TIMESTAMP('2028-10-29 01:00:00') AS hasta_utc,
         -3 AS horas
  UNION ALL SELECT 'Europe/Madrid', TIMESTAMP('2024-01-01 00:00:00'), TIMESTAMP('2024-03-31 01:00:00'), 1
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
  SELECT u.id AS user_id, b.timezone AS zona
  FROM users u
  JOIN branches b ON b.id = u.branch_id AND b.tenant_id = 1
  WHERE u.tenant_id = 1
    AND u.role = 'member'
    AND u.deleted_at IS NULL
),
asist AS (
  SELECT a.member_id AS user_id, a.branch_id, a.session_date AS fecha, q.per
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
  SELECT g.receiver_user_id AS user_id, g.session_date AS fecha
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
control AS (
  SELECT 'control.sedes_sin_zona' AS clave, COUNT(*) AS valor
  FROM branches b
  WHERE b.tenant_id = 1
    AND b.timezone NOT IN (SELECT z.nombre FROM zonas z)
  UNION ALL
  SELECT 'control.zonas_vencidas',
         IF(DATE_ADD(DATE('{{inicio}}'), INTERVAL 16 DAY) >= DATE('2028-10-29'), 1, 0)
)
