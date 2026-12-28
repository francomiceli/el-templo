-- Fix de dato 2026-12-28 (caso Oscar Palacios, user 8104). Escrita a mano.
--
-- El 3/12 se lo cambio de Flex+ a PROGRAMA 3 MESES cobrando el precio completo
-- (tx 3799, 195.000 en efectivo), pero con la opcion "mantener vencimiento": la
-- sub nueva (10730) heredo el fin del Flex+ y quedo del 3/12 al 28/12, 25 dias
-- en vez de 90. El mes de Flex+ que arranco el 28/11 (sub 10489) nunca se cobro
-- aparte, asi que los 3 meses cuentan desde ahi: 28/11 + 90 dias = 26/02/2027
-- (decision de Franco, 2026-12-28).
--
-- No se toca plata: el cobro y el retiro que lo incluye quedan como estan. Solo
-- se corrige la fecha de fin, que no tiene boton en el admin ("Editar fecha"
-- mueve inicio y fin juntos, "Compensar dias" se bloquea con asistencias).
--
-- Cubre los dos estados posibles segun cuando corra: 'active' (antes del cron
-- de vencimiento de las 00:05 del 29/12) o 'expired' (despues, con el socio ya
-- 'inactivo'). En el segundo caso reactiva la sub y devuelve al socio a 'activo'.
--
-- Guardas: cada statement exige el estado ANTERIOR completo. En CI, local y
-- staging viejo las filas no existen y todo es no-op. Reaplicar no cambia nada.
-- Sin punto y coma en comentarios ni en strings (el runner separa por ahi).

-- 1. Auditoria de la correccion, solo si la sub sigue con el fin heredado.
INSERT INTO audit_log (actor_id, action, target_kind, target_id, payload_json, reason, tenant_id, created_at)
SELECT
  ft.recorded_by,
  'reconciliation',
  'subscription',
  s.id,
  JSON_OBJECT(
    'change', 'end_date_corrected',
    'prevEndDate', '2026-12-28',
    'newEndDate', '2027-02-26',
    'prevStatus', s.subscription_status
  ),
  'Cambio a PROGRAMA 3 MESES con el vencimiento heredado del plan anterior. Mig 0397.',
  s.tenant_id,
  NOW()
FROM subscriptions s
JOIN financial_transactions ft ON ft.tenant_id = 1 AND ft.id = 3799
  AND ft.member_id = 8104 AND ft.amount = 195000 AND ft.voided_at IS NULL
WHERE s.id = 10730
  AND s.tenant_id = 1
  AND s.user_id = 8104
  AND s.plan_id = 7
  AND s.start_date = '2026-12-03'
  AND s.end_date = '2026-12-28'
  AND s.subscription_status IN ('active', 'expired');
--> statement-breakpoint

-- 2. Fin corregido. Si el cron ya la vencio, vuelve a 'active'.
UPDATE subscriptions
  SET end_date = '2027-02-26',
      subscription_status = 'active',
      notes = CONCAT(COALESCE(notes, ''), ' [fin corregido 2026-12-28: cambio a 3 meses con vencimiento heredado]')
  WHERE id = 10730
    AND tenant_id = 1
    AND user_id = 8104
    AND plan_id = 7
    AND start_date = '2026-12-03'
    AND end_date = '2026-12-28'
    AND subscription_status IN ('active', 'expired');
--> statement-breakpoint

-- 3. Si el cron ya lo habia dejado 'inactivo', vuelve a 'activo'. Solo con la
-- sub ya corregida y activa.
UPDATE users
  SET status = 'activo'
  WHERE id = 8104
    AND status = 'inactivo'
    AND EXISTS (
      SELECT 1 FROM subscriptions s
      WHERE s.id = 10730
        AND s.tenant_id = 1
        AND s.user_id = 8104
        AND s.subscription_status = 'active'
        AND s.end_date = '2027-02-26'
    );
