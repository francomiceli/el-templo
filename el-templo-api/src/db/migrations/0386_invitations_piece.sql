-- Migration 0386: invitations.piece_kind e invitations.piece_ref
-- Fase 224 (D-03): que pieza trajo a quien activo la invitacion. Dos columnas
-- que admiten NULL: NULL significa sin pieza, como las invitaciones de antes y
-- las del canal asistido. piece_kind es varchar y no enum para que las fases
-- siguientes sumen tipos de pieza sin migrar.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL).
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `invitations` ADD COLUMN `piece_kind` varchar(20) NULL, ADD COLUMN `piece_ref` int NULL;
