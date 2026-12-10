-- Fix de dato 2026-12-10: pago de mas atado a una renovacion que no se hizo.
--
-- El 03/11 Ramiro Podesta (user 8642) pago $80.000 en efectivo en Alberti por
-- un Flex+ que con su 10% de referido salia $72.000. Los $8.000 de mas se
-- cargaron como anticipo de una renovacion (sub 9998, tx 3145, link 3951). No
-- renovo: la sub 9998 arranco sola el 03/12 y figura activa con $64.000 de
-- deuda. Gestion no la puede cancelar porque el sistema exige anular antes el
-- cobro, y ese cobro ya salio de la caja en el retiro del 06/11 (tx 3243).
-- Anularlo seria decir que esa plata nunca entro.
--
-- Esta migracion solo desata la plata de la membresia:
--   1. deja registro en audit_log
--   2. la deuda de la sub 9998 vuelve a su precio completo (64.000 -> 72.000),
--      como hace el sistema cuando una membresia se queda sin su cobro
--   3. borra el vinculo cobro -> membresia (link 3951)
--   4. el cobro pasa de plan_charge a cobro suelto (advance_payment, 'otro') a
--      nombre de Ramiro, con la misma fecha, caja, monto y validacion
-- El vinculo del retiro del 06/11 con este cobro no se toca.
--
-- La cancelacion de la sub 9998 NO se hace aca: se hace despues con el boton
-- Cancelar del admin, que ya no encuentra cobros vivos y corre el camino normal
-- (deuda a 0, estado del alumno, auditoria).
--
-- Guardas: los ids difieren entre entornos (staging es un clon), por eso cada
-- statement exige el estado ANTERIOR completo. En CI, local y staging las filas
-- no existen y todo es no-op. Reaplicar tampoco cambia nada.
-- IMPORTANTE: sin punto y coma en comentarios ni en strings (el runner separa
-- por punto y coma antes de sacar los comentarios).

-- 1. Auditoria, con las mismas guardas que el resto (solo si el cobro sigue
--    atado a la membresia).
INSERT INTO audit_log (actor_id, action, target_kind, target_id, payload_json, reason, tenant_id, created_at)
SELECT
  ft.recorded_by,
  'transaction_unlinked_to_misc',
  'transaction',
  ft.id,
  JSON_OBJECT(
    'fromKind', ft.kind,
    'toKind', 'advance_payment',
    'miscReason', 'otro',
    'removedLinkId', tl.id,
    'subscriptionId', s.id,
    'amount', ft.amount
  ),
  'Pago de mas del 03/11 atado a una renovacion que no se hizo: pasa a cobro suelto del alumno. Mig 0382.',
  ft.tenant_id,
  NOW()
FROM financial_transactions ft
JOIN transaction_links tl ON tl.transaction_id = ft.id AND tl.tenant_id = 1
JOIN subscriptions s ON s.id = tl.target_id AND s.tenant_id = 1
JOIN users u ON u.id = ft.member_id AND u.tenant_id = 1
WHERE ft.id = 3145
  AND ft.tenant_id = 1
  AND ft.member_id = 8642
  AND ft.kind = 'plan_charge'
  AND ft.direction = 'inflow'
  AND ft.amount = 8000
  AND ft.payment_method = 'cash'
  AND ft.transaction_date = '2026-11-03'
  AND ft.voided_at IS NULL
  AND tl.id = 3951
  AND tl.target_kind = 'subscription'
  AND tl.target_id = 9998
  AND tl.allocated_amount = 8000
  AND s.user_id = 8642
  AND s.start_date = '2026-12-03'
  AND s.price_paid = 72000
  AND u.first_name = 'Ramiro'
  AND u.last_name = 'Podesta'
  AND NOT EXISTS (
    SELECT 1 FROM audit_log al
    WHERE al.action = 'transaction_unlinked_to_misc' AND al.target_id = 3145 AND al.tenant_id = 1
  );

-- 2. La deuda de la sub 9998 vuelve a su precio completo. Guardada en el saldo
--    anterior (64.000) y en que el vinculo todavia exista.
UPDATE balances b
JOIN transaction_links tl ON tl.id = 3951 AND tl.tenant_id = 1 AND tl.transaction_id = 3145
  AND tl.target_kind = 'subscription' AND tl.target_id = 9998 AND tl.allocated_amount = 8000
JOIN financial_transactions ft ON ft.id = tl.transaction_id AND ft.tenant_id = 1 AND ft.member_id = 8642
  AND ft.kind = 'plan_charge' AND ft.amount = 8000 AND ft.transaction_date = '2026-11-03' AND ft.voided_at IS NULL
SET b.amount = 72000, b.last_recomputed_at = NOW()
WHERE b.id = 3471
  AND b.tenant_id = 1
  AND b.member_id = 8642
  AND b.target_kind = 'subscription'
  AND b.target_id = 9998
  AND b.amount = 64000;

-- 3. Borrar el vinculo cobro -> membresia.
DELETE tl FROM transaction_links tl
JOIN financial_transactions ft ON ft.id = tl.transaction_id AND ft.tenant_id = 1 AND ft.member_id = 8642
  AND ft.kind = 'plan_charge' AND ft.amount = 8000 AND ft.transaction_date = '2026-11-03' AND ft.voided_at IS NULL
WHERE tl.id = 3951
  AND tl.tenant_id = 1
  AND tl.transaction_id = 3145
  AND tl.target_kind = 'subscription'
  AND tl.target_id = 9998
  AND tl.allocated_amount = 8000;

-- 4. El cobro pasa a cobro suelto del alumno. Solo si ya no quedo atado a
--    ninguna membresia (el statement 3 corrio).
UPDATE financial_transactions
SET kind = 'advance_payment',
    misc_reason = 'otro',
    notes = 'Saldo a favor: pago de mas del 03/11, era anticipo de una renovacion Flex+ que no se hizo'
WHERE id = 3145
  AND tenant_id = 1
  AND member_id = 8642
  AND kind = 'plan_charge'
  AND direction = 'inflow'
  AND amount = 8000
  AND payment_method = 'cash'
  AND transaction_date = '2026-11-03'
  AND voided_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM transaction_links tl
    WHERE tl.transaction_id = 3145 AND tl.target_kind = 'subscription' AND tl.tenant_id = 1
  );
