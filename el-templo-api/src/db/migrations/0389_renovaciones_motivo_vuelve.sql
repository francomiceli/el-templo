-- 0389_renovaciones_motivo_vuelve.sql
-- Renovaciones: motivo "Vacaciones / vuelve" con fecha de vuelta (pedido de Franco, 2026-12-14).
--
-- Hoy "Otro" concentra la mayoria de los motivos de no renovacion y no hay forma
-- de decir "se tomo vacaciones, vuelve en enero". Esta migracion agrega:
--      renewal_reasons.expects_return          el motivo implica que la persona aviso que vuelve
--      renewal_followups.expected_return_date  cuando dijo que vuelve, opcional
-- y siembra el motivo "Vacaciones / vuelve" con expects_return en 1 para CADA
-- tenant que ya tenga motivos, sin duplicar si ya existe (hay unico tenant + label).
--
-- El motivo nuevo queda al final del orden de cada tenant (maximo sort_order mas
-- uno) para no tocar el orden de las filas existentes, el staff lo reordena desde
-- la gestion de motivos si quiere. Los motivos y seguimientos que ya existian
-- quedan con expects_return en 0 y fecha NULL, o sea sin cambios.
--
-- Staging y prod comparten servidor MySQL, todo lo commiteado corre contra prod.
--
-- Hand-written: nunca drizzle-kit push/migrate/generate, la tabla _migrations es
-- la unica fuente de verdad.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `renewal_reasons`
  ADD COLUMN `expects_return` tinyint(1) NOT NULL DEFAULT 0 AFTER `is_active`;
--> statement-breakpoint

ALTER TABLE `renewal_followups`
  ADD COLUMN `expected_return_date` date NULL AFTER `reason_note`;
--> statement-breakpoint

INSERT INTO renewal_reasons (`tenant_id`, `label`, `sort_order`, `expects_return`)
SELECT r.tenant_id, 'Vacaciones / vuelve', MAX(r.sort_order) + 1, 1
FROM renewal_reasons r
GROUP BY r.tenant_id
HAVING SUM(r.label = 'Vacaciones / vuelve') = 0;
