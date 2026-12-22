-- Compartir: abiertos contra compartidos, antes y después del rediseño. SOLO LECTURA.
-- Cambiar @corte por el momento (UTC) en que la versión nueva quedó disponible en las tiendas.
-- Cuenta una pieza como compartida si salió dentro de las 24 h de abierta por primera vez, así las
-- dos ventanas tienen el mismo tiempo para completarse. Por eso deja afuera las últimas 24 h.
-- No entra «Mi 2026» (piece_kind = 'year'): no pasa por esta pantalla y no registra la apertura.
SET @corte = '2026-12-22 02:21:00', @dias = 14;
SELECT IF(first_opened_at < @corte, '1 antes', '2 después') AS ventana, piece_kind AS pieza,
  COUNT(*) AS abiertas, COUNT(DISTINCT user_id) AS personas,
  SUM(COALESCE(first_shared_at <= first_opened_at + INTERVAL 24 HOUR, 0)) AS compartidas,
  ROUND(100 * AVG(COALESCE(first_shared_at <= first_opened_at + INTERVAL 24 HOUR, 0)), 1) AS pct
FROM share_pieces
WHERE tenant_id = 1 AND piece_kind <> 'year'
  AND first_opened_at >= GREATEST(@corte - INTERVAL @dias DAY, '2026-12-16 19:54:00')
  AND first_opened_at < LEAST(@corte + INTERVAL @dias DAY, NOW() - INTERVAL 24 HOUR)
GROUP BY ventana, piece_kind WITH ROLLUP;
-- Con qué salieron las compartidas (existe desde la 1.12.0; sin dato = versión anterior).
SELECT piece_kind AS pieza, COALESCE(last_media, 'sin dato') AS salio_con, COUNT(*) AS piezas
FROM share_pieces WHERE tenant_id = 1 AND piece_kind <> 'year' AND last_shared_at >= @corte GROUP BY pieza, salio_con;
-- Personas por versión de la app (existe desde el 2026-12-22): la comparación más limpia, porque
-- después de publicar conviven alumnos con la versión vieja y con la nueva.
-- OJO: incluye las compartidas de «Mi 2026», que no tienen apertura; no dividir una por la otra.
SELECT COALESCE(app_version, 'sin dato') AS version, platform AS plataforma, event AS paso, COUNT(DISTINCT user_id) AS personas
FROM community_usage_days WHERE tenant_id = 1 AND event IN ('share_opened', 'share_shared') GROUP BY version, plataforma, paso;
