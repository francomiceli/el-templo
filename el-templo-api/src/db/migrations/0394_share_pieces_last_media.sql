-- Migration 0394: con que se compartio cada pieza (foto propia, video o nada)
-- Pedido de Franco (2026-12-21): al armar el informe de compartidas no habia
-- forma de saber si el alumno uso una foto propia, porque la imagen se arma en
-- el telefono y la app solo avisaba que pieza fue y a que app la mando.
--
-- last_media: 'none' (fondo de El Templo), 'photo' (foto propia) o 'video'
-- (video propio). NULL = la app que compartio todavia no mandaba el dato.
-- last_background: el fondo elegido cuando no hay foto ni video (anillas,
-- barra, templo). NULL si hubo foto o video, o si la pieza no tiene fondos.
-- Igual que last_target: guardan lo del ULTIMO compartido de la pieza.
--
-- Solo agrega dos columnas que admiten NULL: no toca filas existentes.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad (staging y prod comparten servidor MySQL).
-- Un comentario SQL NUNCA debe contener el separador de statements.

ALTER TABLE `share_pieces`
  ADD COLUMN `last_media` varchar(10) NULL,
  ADD COLUMN `last_background` varchar(20) NULL;
