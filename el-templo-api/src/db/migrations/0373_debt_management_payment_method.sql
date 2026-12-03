-- Deudas: modo de pago en la gestion de la deuda (pedido de Franco, 2026-12-03).
--
-- Una columna nueva en debt_management, al lado de la promesa de pago:
--   payment_method  ENUM('cash', 'transfer', 'card') NULL
--       Efectivo / Transferencia / Tarjeta, mismos valores que
--       financial_transactions.payment_method.
--       NULL = todavia no se eligio (por defecto ninguno, lo carga gestion).
--
-- Las deudas ya gestionadas quedan sin modo de pago.
-- Solo agrega una columna, no borra ni renombra nada.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.

ALTER TABLE debt_management
  ADD COLUMN payment_method ENUM('cash', 'transfer', 'card') NULL AFTER promised_payment_date;
