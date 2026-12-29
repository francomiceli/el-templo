-- Extension de 7 dias a las membresias de las sedes de Argentina por el cierre
-- de fiestas (pedido de Franco, 2026-12-28). Escrita a mano. Precedente: 0231
-- (2 dias por la mudanza de Alem).
--
-- El cierre va del lunes 28/12/2026 al domingo 3/1/2027 (7 dias corridos, los
-- feriados "Cerrado x fiestas" cargados para AR). Barcelona no cerro y queda
-- afuera. La regla es una sola: todo se corre 7 dias, sin cambiar duraciones ni
-- plata.
--
-- Alcance (solo tenant 1, sedes con country = 'AR'):
--   1. ACTIVAS que tocan el cierre: end_date + 7. Las PAUSADAS quedan afuera:
--      al reanudar, la pausa ya les devuelve todos los dias que estuvieron
--      pausadas, cierre incluido (a diferencia de la 0231, que las sumaba).
--   2. VENCIDAS durante el cierre (fin entre el 28/12 y el 3/1) de alumnos que
--      no tienen otra membresia vigente ni programada: vuelven a 'active' con
--      end_date + 7, para que no dependa de la hora del deploy.
--   3. Los alumnos del punto 2 vuelven a 'activo', con su fila en el historial
--      de estados.
--   4. PROGRAMADAS (renovacion ya cargada) del mismo grupo de plan que quedarian
--      pisadas por la vigente extendida: start_date y end_date + 7. Las que
--      arrancan despues del nuevo fin (por ejemplo las altas que empiezan el
--      4/1 sin membresia previa) no se tocan.
--   5. Reservas de turno fijo de la renovacion corrida, en la semana que dejo
--      libre: se cancelan solo las de horarios que la vigente no tiene. Mismo
--      criterio que syncBookingsAfterShift del servicio.
--   6. Reservas de turno fijo de la semana agregada al final. Son 7 dias, asi
--      que cada dia de la semana cae una sola vez: una reserva por turno fijo.
--      Mismo criterio que populateBookings (saltea feriados, horarios inactivos
--      y turnos ya registrados como falta, no pisa reservas vivas).
-- Fuera de alcance: canceladas, completadas, cambiadas, y las vencidas antes
-- del cierre.
--
-- Idempotente por el marcador en notes: una segunda corrida no vuelve a sumar
-- dias. Los pasos 3, 5 y 6 se apoyan en las filas marcadas y repetirlos no
-- cambia nada. Los recordatorios de vencimiento se calculan por fecha exacta,
-- asi que corren solos 7 dias hacia adelante.
--
-- Sin punto y coma en comentarios ni en strings (el runner separa por ahi).

-- 1. Activas.
UPDATE subscriptions s
JOIN branches b ON b.id = s.branch_id AND b.tenant_id = 1 AND b.country = 'AR'
  SET s.end_date = DATE_ADD(s.end_date, INTERVAL 7 DAY),
      s.notes = CONCAT(COALESCE(s.notes, ''), ' [cierre fiestas 2026-12: +7 dias]')
  WHERE s.tenant_id = 1
    AND s.subscription_status = 'active'
    AND s.end_date IS NOT NULL
    AND s.end_date >= '2026-12-28'
    AND s.start_date <= '2027-01-03'
    AND (s.notes IS NULL OR s.notes NOT LIKE '%[cierre fiestas 2026-12: +7 dias]%');
--> statement-breakpoint

-- 2. Vencidas durante el cierre, sin otra membresia vigente ni programada.
-- La tabla derivada lleva DISTINCT para que MySQL la materialice (no se puede
-- leer subscriptions directo mientras se la actualiza).
UPDATE subscriptions s
JOIN branches b ON b.id = s.branch_id AND b.tenant_id = 1 AND b.country = 'AR'
LEFT JOIN (
  SELECT DISTINCT o.user_id
  FROM subscriptions o
  WHERE o.tenant_id = 1
    AND o.subscription_status IN ('active', 'paused', 'scheduled')
) viva ON viva.user_id = s.user_id
  SET s.subscription_status = 'active',
      s.end_date = DATE_ADD(s.end_date, INTERVAL 7 DAY),
      s.notes = CONCAT(COALESCE(s.notes, ''), ' [cierre fiestas 2026-12: +7 dias]')
  WHERE s.tenant_id = 1
    AND s.subscription_status = 'expired'
    AND s.end_date BETWEEN '2026-12-28' AND '2027-01-03'
    AND viva.user_id IS NULL
    AND (s.notes IS NULL OR s.notes NOT LIKE '%[cierre fiestas 2026-12: +7 dias]%');
--> statement-breakpoint

-- 3. Alumnos del paso 2 que el cron habia dejado inactivos. Mismo criterio que
-- recomputeUserStatus: membresia vigente hoy y de un plan que no es de prueba
-- (un pase de prueba da acceso pero no pone 'activo'). Primero el historial de
-- estados, mientras todavia figuran inactivos, y despues el estado.
INSERT INTO user_status_history (tenant_id, user_id, from_status, to_status, source)
SELECT DISTINCT 1, u.id, 'inactivo', 'activo', 'mig_0398'
FROM users u
JOIN subscriptions s ON s.user_id = u.id AND s.tenant_id = 1
  AND s.subscription_status = 'active'
  AND s.start_date <= CURDATE()
  AND s.end_date >= CURDATE()
  AND s.notes LIKE '%[cierre fiestas 2026-12: +7 dias]%'
JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = 1 AND sp.is_trial = 0
WHERE u.tenant_id = 1
  AND u.status = 'inactivo';
--> statement-breakpoint

UPDATE users u
JOIN subscriptions s ON s.user_id = u.id AND s.tenant_id = 1
  AND s.subscription_status = 'active'
  AND s.start_date <= CURDATE()
  AND s.end_date >= CURDATE()
  AND s.notes LIKE '%[cierre fiestas 2026-12: +7 dias]%'
JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = 1 AND sp.is_trial = 0
  SET u.status = 'activo'
  WHERE u.tenant_id = 1
    AND u.status = 'inactivo';
--> statement-breakpoint

-- 4. Programadas que quedarian pisadas por la vigente extendida. El nuevo fin
-- de la vigente sale de una tabla derivada con GROUP BY (materializada).
UPDATE subscriptions s
JOIN branches b ON b.id = s.branch_id AND b.tenant_id = 1 AND b.country = 'AR'
JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = 1
  AND sp.plan_category IN ('presencial', 'paquete')
JOIN (
  SELECT a.user_id, MAX(a.end_date) AS nuevo_fin
  FROM subscriptions a
  JOIN subscription_plans ap ON ap.id = a.plan_id AND ap.tenant_id = 1
    AND ap.plan_category IN ('presencial', 'paquete')
  WHERE a.tenant_id = 1
    AND a.subscription_status = 'active'
    AND a.notes LIKE '%[cierre fiestas 2026-12: +7 dias]%'
  GROUP BY a.user_id
) vigente ON vigente.user_id = s.user_id
  SET s.start_date = DATE_ADD(s.start_date, INTERVAL 7 DAY),
      s.end_date = DATE_ADD(s.end_date, INTERVAL 7 DAY),
      s.notes = CONCAT(COALESCE(s.notes, ''), ' [cierre fiestas 2026-12: +7 dias]')
  WHERE s.tenant_id = 1
    AND s.subscription_status = 'scheduled'
    AND s.end_date IS NOT NULL
    AND s.start_date < vigente.nuevo_fin
    AND (s.notes IS NULL OR s.notes NOT LIKE '%[cierre fiestas 2026-12: +7 dias]%');
--> statement-breakpoint

-- 5. Semana que la renovacion corrida dejo libre: se cancelan sus reservas de
-- horarios que la vigente no tiene. Las de horarios compartidos quedan vivas.
UPDATE bookings k
JOIN subscriptions s ON s.user_id = k.member_id AND s.tenant_id = 1
  AND s.subscription_status = 'scheduled'
  AND s.notes LIKE '%[cierre fiestas 2026-12: +7 dias]%'
JOIN subscription_schedules ss ON ss.subscription_id = s.id AND ss.tenant_id = 1
  AND ss.schedule_id = k.schedule_id
LEFT JOIN (
  SELECT DISTINCT a.user_id, sa.schedule_id
  FROM subscriptions a
  JOIN subscription_schedules sa ON sa.subscription_id = a.id AND sa.tenant_id = 1
  WHERE a.tenant_id = 1
    AND a.subscription_status = 'active'
    AND a.notes LIKE '%[cierre fiestas 2026-12: +7 dias]%'
) de_la_vigente ON de_la_vigente.user_id = k.member_id
  AND de_la_vigente.schedule_id = k.schedule_id
  SET k.booking_status = 'cancelado',
      k.cancelled_at = NOW(),
      k.waitlist_position = NULL
  WHERE k.tenant_id = 1
    AND k.booking_date >= DATE_SUB(s.start_date, INTERVAL 7 DAY)
    AND k.booking_date < s.start_date
    AND k.booking_date >= CURDATE()
    AND k.booking_status IN ('reservado', 'lista_espera')
    AND (k.source IS NULL OR k.source <> 'wellhub')
    AND de_la_vigente.user_id IS NULL;
--> statement-breakpoint

-- 6. Reservas de turno fijo de la semana agregada (de end_date - 6 a end_date).
-- La fecha de cada turno es el unico dia de esa semana que cae en su
-- day_of_week (1 = lunes ... 7 = domingo, WEEKDAY() devuelve 0 = lunes). El ON
-- DUPLICATE KEY deja intacta una reserva viva del mismo turno.
INSERT INTO bookings (member_id, schedule_id, booking_date, booking_status, tenant_id)
SELECT t.member_id, t.schedule_id, t.booking_date, 'reservado', 1
FROM (
  SELECT
    s.user_id AS member_id,
    ss.schedule_id AS schedule_id,
    DATE_ADD(
      DATE_SUB(s.end_date, INTERVAL 6 DAY),
      INTERVAL MOD(sc.day_of_week - (WEEKDAY(DATE_SUB(s.end_date, INTERVAL 6 DAY)) + 1) + 7, 7) DAY
    ) AS booking_date
  FROM subscriptions s
  JOIN branches b ON b.id = s.branch_id AND b.tenant_id = 1 AND b.country = 'AR'
  JOIN subscription_schedules ss ON ss.subscription_id = s.id AND ss.tenant_id = 1
  JOIN schedules sc ON sc.id = ss.schedule_id AND sc.tenant_id = 1 AND sc.is_active = 1
  WHERE s.tenant_id = 1
    AND s.subscription_status IN ('active', 'scheduled')
    AND s.end_date IS NOT NULL
    AND s.notes LIKE '%[cierre fiestas 2026-12: +7 dias]%'
) t
WHERE t.booking_date >= CURDATE()
  AND NOT EXISTS (
    SELECT 1 FROM holidays h
    WHERE h.tenant_id = 1 AND h.country = 'AR' AND h.date = t.booking_date
  )
  AND NOT EXISTS (
    SELECT 1 FROM bookings falta
    WHERE falta.tenant_id = 1
      AND falta.member_id = t.member_id
      AND falta.schedule_id = t.schedule_id
      AND falta.booking_date = t.booking_date
      AND falta.booking_status = 'no_show'
  )
ON DUPLICATE KEY UPDATE booking_status = bookings.booking_status;
