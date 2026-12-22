-- community_usage_control.sql
-- Fase 230, medición de comunidad (REQ-14): control diario del registro de uso.
--
-- SOLO LECTURA: es un único SELECT sobre community_usage_days. Se corre en
-- producción con el usuario de solo lectura después del deploy y cada vez que
-- haya dudas. Vive en src/db/scripts/ a propósito: el runner de migraciones
-- solo lee migrations/, así que nunca se aplica solo.
--
-- tenant_id = 1 es El Templo. Resultados agregados, sin nombres.
--
-- Columnas: dia (en la zona de la sede del alumno), funcion, plataforma,
-- personas, usos y ultimo_registro_utc. Va desde hace 14 días hasta hoy.
--
-- Cómo leerla
--  * Si el día de hoy o el de ayer no aparece, o falta entera una función que
--    otros días está, el registro dejó de guardar: buscar en los logs de la API
--    el texto "community use: no se pudo registrar el uso". Muy temprano es
--    normal que hoy todavía no esté, y las funciones de poco uso (encuentros,
--    regalos, compartir) pueden faltar un día suelto.
--  * personas es el número que vale. usos es aproximado, porque un pedido puede
--    repetirse al refrescar la pantalla o al reintentar.
--  * personas no se suma entre días ni entre plataformas: la misma persona
--    cuenta en cada fila donde aparece.
--  * sin_dato es quien todavía no arrancó una app 1.11.0 o más nueva.
--  * Abrir Olimpo desde la portada de Ágora y el clic en el enlace de un
--    encuentro no se miden. olimpo_detail es usar Olimpo por dentro (cambiar de
--    sede o de pestaña, llegar por un aviso). Con la tabla del mes vacía la
--    pantalla pide sola el mes pasado y eso también cuenta: un salto a principio
--    de mes no es más interés.
--  * ultimo_registro_utc es la hora UTC que escribió la API, tal cual (no
--    cambiar el time_zone de la sesión antes de correr la consulta).
--
-- Las dos fechas salen como texto para que ningún cliente les corra la hora.
SELECT
  DATE_FORMAT(local_date, '%Y-%m-%d') AS dia,
  event AS funcion,
  platform AS plataforma,
  COUNT(DISTINCT user_id) AS personas,
  SUM(use_count) AS usos,
  DATE_FORMAT(MAX(last_at), '%Y-%m-%d %H:%i:%s') AS ultimo_registro_utc
FROM community_usage_days
WHERE tenant_id = 1
  AND local_date >= CURRENT_DATE - INTERVAL 14 DAY
GROUP BY local_date, event, platform
ORDER BY local_date DESC, event, platform;
