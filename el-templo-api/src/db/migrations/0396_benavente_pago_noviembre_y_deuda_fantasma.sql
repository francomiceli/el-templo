-- Fix de dato 2026-12-23 (caso Claudia Benavente, user 6785). Escrita a mano.
--
-- Le quedaron dos deudas que no corresponden:
--   a) 65.000 del Flex del 15/11 al 15/12 (sub 10229). Estaba pago desde el
--      14/11 (tx 3372, transferencia) y vino a clases en ese periodo. El 23/12,
--      corrigiendo la carga de diciembre, se anulo tambien ese cobro. Se
--      restituye el cobro tal como estaba: poner solo la deuda en 0 le sacaria
--      65.000 a los ingresos de noviembre.
--   b) 58.500 de una renovacion Flex sin cobrar (sub 10909) que el cambio de
--      plan del 14/12 cancelo sin saldar. El codigo ya cubre los casos futuros.
--      Era la unica fila asi en prod (consulta de solo lectura del 23/12).
--
-- Guardas: cada statement exige el estado ANTERIOR completo. En CI, local y
-- staging viejo las filas no existen y todo es no-op. Reaplicar no cambia nada.
-- Sin punto y coma en comentarios ni en strings (el runner separa por ahi).

-- 1. Auditoria de la restitucion, solo si el cobro sigue anulado y la deuda viva.
INSERT INTO audit_log (actor_id, action, target_kind, target_id, payload_json, reason, tenant_id, created_at)
SELECT
  ft.recorded_by,
  'reconciliation',
  'transaction',
  ft.id,
  JSON_OBJECT(
    'change', 'void_reverted',
    'subscriptionId', 10229,
    'amount', ft.amount,
    'voidedAt', ft.voided_at,
    'voidedBy', ft.voided_by,
    'voidReason', ft.void_reason
  ),
  'Cobro de noviembre anulado por error al corregir la carga de diciembre. Mig 0396.',
  ft.tenant_id,
  NOW()
FROM financial_transactions ft
JOIN balances b ON b.tenant_id = 1 AND b.member_id = 6785
  AND b.target_kind = 'subscription' AND b.target_id = 10229 AND b.amount = 65000
JOIN transaction_links tl ON tl.tenant_id = 1 AND tl.transaction_id = ft.id
  AND tl.target_kind = 'subscription' AND tl.target_id = 10229 AND tl.allocated_amount = 65000
WHERE ft.id = 3372
  AND ft.tenant_id = 1
  AND ft.member_id = 6785
  AND ft.amount = 65000
  AND ft.transaction_date = '2026-11-14'
  AND ft.voided_at IS NOT NULL
  AND ft.void_reason = 'no corresponde'
  AND NOT EXISTS (
    SELECT 1 FROM audit_log al
    WHERE al.tenant_id = 1 AND al.action = 'reconciliation'
      AND al.target_kind = 'transaction' AND al.target_id = 3372
  );

-- 2. El cobro del 14/11 vuelve a estar vigente y su deuda en 0, en un solo
--    statement para que nunca quede uno sin el otro.
UPDATE financial_transactions ft
JOIN balances b ON b.tenant_id = 1 AND b.member_id = 6785
  AND b.target_kind = 'subscription' AND b.target_id = 10229 AND b.amount = 65000
JOIN transaction_links tl ON tl.tenant_id = 1 AND tl.transaction_id = ft.id
  AND tl.target_kind = 'subscription' AND tl.target_id = 10229 AND tl.allocated_amount = 65000
SET ft.voided_at = NULL,
    ft.voided_by = NULL,
    ft.void_reason = NULL,
    b.amount = 0,
    b.last_recomputed_at = NOW()
WHERE ft.id = 3372
  AND ft.tenant_id = 1
  AND ft.member_id = 6785
  AND ft.amount = 65000
  AND ft.transaction_date = '2026-11-14'
  AND ft.voided_at IS NOT NULL
  AND ft.void_reason = 'no corresponde';

-- 3. Deuda de la renovacion que nunca existio (sub 10909, cancelada y sin
--    ningun cobro vinculado).
UPDATE balances b
JOIN subscriptions s ON s.id = b.target_id AND s.tenant_id = 1
SET b.amount = 0, b.last_recomputed_at = NOW()
WHERE b.tenant_id = 1
  AND b.member_id = 6785
  AND b.target_kind = 'subscription'
  AND b.target_id = 10909
  AND b.amount = 58500
  AND s.user_id = 6785
  AND s.subscription_status = 'cancelled'
  AND s.notes = 'Cancelado por cambio de plan'
  AND NOT EXISTS (
    SELECT 1 FROM transaction_links tl
    WHERE tl.tenant_id = 1 AND tl.target_kind = 'subscription' AND tl.target_id = 10909
  );
